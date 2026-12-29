import XCTest

/// Un dedo en los chats, con el Safari de verdad: desplaza, escribe, envía, se va y vuelve. Lo que pasa por dentro lo va apuntando la propia página (apunta.js).
final class Chats: XCTestCase {
    private let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
    private let sitio = "http://localhost:3000", apuntes = "/tmp/mirar/3000.txt"

    private func foto(_ n: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot(), quality: .medium)
        a.name = n; a.lifetime = .keepAlways; add(a)
    }
    /// En el mismo registro que escribe la página: así se lee en orden.
    private func marca(_ texto: String) {
        guard let f = try? FileHandle(forWritingTo: URL(fileURLWithPath: apuntes)) else { return }
        f.seekToEndOfFile(); f.write("-------- \(texto)\n".data(using: .utf8)!); f.closeFile()
    }
    private func ahora(_ clave: String) -> String {
        let todo = (try? String(contentsOfFile: apuntes, encoding: .utf8)) ?? ""
        guard let l = todo.split(separator: "\n").last(where: { $0.contains(" estado {") }), let r = l.range(of: "\"\(clave)\":") else { return "?" }
        return String(l[r.upperBound...].prefix { $0 != "," && $0 != "}" })
    }
    private func estado(_ clave: String) -> String { sleep(1); return ahora(clave) }
    private func arrastra(_ de: Double, _ a: Double) {
        let c = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: de)), d = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: a))
        c.press(forDuration: 0.05, thenDragTo: d)
        sleep(1)
    }

    func testChats() {
        continueAfterFailure = true
        XCUIDevice.shared.system.open(URL(string: "\(sitio)/")!)
        XCTAssert(safari.wait(for: .runningForeground, timeout: 60), "Safari no abre")
        let fin = Date().addingTimeInterval(150), abierto = "/tmp/mirar/3000.abierto"
        while Date() < fin, !FileManager.default.fileExists(atPath: abierto) { usleep(300_000) }
        guard FileManager.default.fileExists(atPath: abierto) else { foto("0-sin-abrir"); return XCTFail("La conversación no se abre") }
        sleep(1)
        foto("1-abierto")

        marca("el dedo baja: se ven los de antes")
        arrastra(0.35, 0.7); arrastra(0.35, 0.7)
        foto("2-arriba")
        let sube = Double(estado("sube")) ?? 0
        marca("sube \(sube)")
        XCTAssertLessThan(sube, -200, "Los mensajes no se desplazan")
        arrastra(0.65, 0.25); arrastra(0.65, 0.25); arrastra(0.65, 0.25)

        marca("toca donde se escribe")
        let caja = safari.webViews.textViews.firstMatch
        if !caja.waitForExistence(timeout: 10) { print(safari.debugDescription) }
        caja.tap()
        sleep(2)
        // La primera vez, el teclado enseña a escribir deslizando el dedo.
        let sigue = safari.buttons["Continue"]
        if sigue.exists { sigue.tap(); sleep(1) }
        for (i, texto) in ["Hola con el dedo", "Otro seguido"].enumerated() {
            guard safari.keyboards.firstMatch.exists else { marca("sin teclado"); break }
            safari.typeText(texto)
            foto("\(3 + i * 2)-escrito")
            let antes = estado("globos")
            let enviar = safari.webViews.buttons["Enviar"].firstMatch
            if !enviar.waitForExistence(timeout: 5) { print(safari.debugDescription) }
            marca("UN toque en Enviar; hay \(antes)")
            enviar.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
            sleep(1)
            foto("\(4 + i * 2)-enviado")
            let hay = estado("globos"), teclado = safari.keyboards.firstMatch.exists
            marca("ahora hay \(hay); teclado \(teclado)")
            XCTAssertEqual(Int(hay), (Int(antes) ?? 0) + 1, "Un toque, un mensaje")
            XCTAssert(teclado, "El teclado se baja al enviar")
        }

        // Se va a otra cosa, mientras le escriben, y vuelve.
        let antes = Int(estado("globos")) ?? 0
        marca("se va")
        XCUIDevice.shared.press(.home)
        sleep(6)
        var pide = URLRequest(url: URL(string: "\(sitio)/leo")!); pide.httpMethod = "POST"
        URLSession.shared.dataTask(with: pide).resume()
        sleep(14)
        marca("vuelve; había \(antes)")
        safari.activate()
        let t0 = Date()
        while Date().timeIntervalSince(t0) < 25, (Int(ahora("globos")) ?? 0) <= antes { usleep(200_000) }
        marca(String(format: "tardó %.1f s en verse", Date().timeIntervalSince(t0)))
        XCTAssertGreaterThan(Int(ahora("globos")) ?? 0, antes, "Al volver no sale lo que llegó")
        foto("7-vuelve")
    }
}
