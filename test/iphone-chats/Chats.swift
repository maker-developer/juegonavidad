import XCTest

/// Un dedo en los chats, con el Safari de verdad: desplaza, escribe y envía. Lo que pasa por dentro lo va apuntando la propia página (apunta.js).
final class Chats: XCTestCase {
    private let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")

    override func setUp() { continueAfterFailure = true }
    func test1Esta() { probar(3000, "esta", exige: true) }
    func test2Publicada() { probar(3100, "publicada", exige: false) }

    private func foto(_ n: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot(), quality: .medium)
        a.name = n; a.lifetime = .keepAlways; add(a)
    }
    /// En el mismo registro que escribe la página: así se lee en orden.
    private func marca(_ puerto: Int, _ texto: String) {
        let url = URL(fileURLWithPath: "/tmp/mirar/\(puerto).txt")
        guard let f = try? FileHandle(forWritingTo: url) else { return }
        f.seekToEndOfFile(); f.write("-------- \(texto)\n".data(using: .utf8)!); f.closeFile()
    }
    private func estado(_ puerto: Int, _ clave: String) -> String {
        sleep(1)
        let todo = (try? String(contentsOfFile: "/tmp/mirar/\(puerto).txt", encoding: .utf8)) ?? ""
        guard let l = todo.split(separator: "\n").last(where: { $0.contains(" estado {") }), let r = l.range(of: "\"\(clave)\":") else { return "?" }
        return String(l[r.upperBound...].prefix { $0 != "," && $0 != "}" })
    }
    private func arrastra(_ de: Double, _ a: Double) {
        let c = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: de)), d = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: a))
        c.press(forDuration: 0.05, thenDragTo: d)
        sleep(1)
    }

    private func probar(_ puerto: Int, _ n: String, exige: Bool) {
        XCUIDevice.shared.system.open(URL(string: "http://localhost:\(puerto)/")!)
        XCTAssert(safari.wait(for: .runningForeground, timeout: 60), "Safari no abre")
        let fin = Date().addingTimeInterval(120), abierto = "/tmp/mirar/\(puerto).abierto"
        while Date() < fin, !FileManager.default.fileExists(atPath: abierto) { usleep(300_000) }
        guard FileManager.default.fileExists(atPath: abierto) else {
            foto("\(n)-0-sin-abrir")
            if exige { XCTFail("La conversación no se abre") }
            return
        }
        sleep(1)
        foto("\(n)-1-abierto")

        marca(puerto, "el dedo baja: se ven los de antes")
        arrastra(0.35, 0.7); arrastra(0.35, 0.7)
        foto("\(n)-2-arriba")
        let sube = Double(estado(puerto, "sube")) ?? 0
        marca(puerto, "sube \(sube)")
        if exige { XCTAssertLessThan(sube, -200, "Los mensajes no se desplazan") }
        arrastra(0.65, 0.25); arrastra(0.65, 0.25); arrastra(0.65, 0.25)

        marca(puerto, "toca donde se escribe")
        let caja = safari.webViews.textViews.firstMatch
        if !caja.waitForExistence(timeout: 10) { print(safari.debugDescription) }
        caja.tap()
        sleep(2)
        // La primera vez, el teclado enseña a escribir deslizando el dedo.
        let sigue = safari.buttons["Continue"]
        if sigue.exists { sigue.tap(); sleep(1) }
        for (i, texto) in ["Hola con el dedo", "Otro seguido"].enumerated() {
            guard safari.keyboards.firstMatch.exists else { marca(puerto, "sin teclado"); break }
            safari.typeText(texto)
            foto("\(n)-\(3 + i * 2)-escrito")
            let antes = estado(puerto, "globos")
            let enviar = safari.webViews.buttons["Enviar"].firstMatch
            if !enviar.waitForExistence(timeout: 5) { print(safari.debugDescription) }
            marca(puerto, "UN toque en Enviar; hay \(antes)")
            enviar.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
            sleep(1)
            foto("\(n)-\(4 + i * 2)-enviado")
            let ahora = estado(puerto, "globos"), teclado = safari.keyboards.firstMatch.exists
            marca(puerto, "ahora hay \(ahora); teclado \(teclado)")
            if exige {
                XCTAssertEqual(Int(ahora), (Int(antes) ?? 0) + 1, "Un toque, un mensaje")
                XCTAssert(teclado, "El teclado se baja al enviar")
            }
        }
    }
}
