import XCTest

/// Instala la web desde Safari, como lo haría una persona, y la abre desde su icono. El recorrido lo hace la propia página.
final class Mirar: XCTestCase {
    private let casa = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    private let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")

    override func setUp() { continueAfterFailure = true }
    func testPublicada() { recorrer(puerto: 3000, nombre: "Sabichoso") }

    private func foto(_ n: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot(), quality: .medium)
        a.name = n; a.lifetime = .keepAlways; add(a)
    }
    private func contar(_ titulo: String, _ app: XCUIApplication) { print("=====\(titulo)\n\(app.debugDescription)\n=====fin") }

    /// Lo primero que se pueda tocar y se llame así.
    private func busca(_ app: XCUIApplication, _ nombres: [String], _ espera: TimeInterval = 4) -> XCUIElement? {
        let fin = Date().addingTimeInterval(espera)
        repeat {
            for n in nombres {
                let p = NSPredicate(format: "label ==[c] %@ OR identifier ==[c] %@ OR label BEGINSWITH[c] %@", n, n, n)
                for q in [app.buttons, app.cells, app.menuItems, app.staticTexts, app.otherElements] {
                    if let e = q.matching(p).allElementsBoundByIndex.first(where: { $0.exists && !$0.frame.isEmpty && $0.isHittable }) { return e }
                }
            }
            usleep(300_000)
        } while Date() < fin
        return nil
    }

    /// Abre la hoja de compartir. Con la página a medio cargar, el menú sale sin esa opción: se cierra y se prueba otra vez.
    private func compartir(_ nombre: String) {
        for i in 1...6 {
            if let b = busca(safari, ["ShareButton", "Share"], 2) { b.tap(); return }
            busca(safari, ["MoreMenuButton", "More", "PageMenuButton", "Page Menu", "PageFormatMenuButton"], 3)?.tap()
            if let b = busca(safari, ["ShareButton", "Share"], 4) { b.tap(); return }
            foto("\(nombre)-2-menu-\(i)")
            contar("menu \(i)", safari)
            safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.25)).tap()
            sleep(5)
        }
    }

    private func recorrer(puerto: Int, nombre: String) {
        XCUIDevice.shared.system.open(URL(string: "http://localhost:\(puerto)/instalar")!)
        XCTAssert(safari.wait(for: .runningForeground, timeout: 60), "Safari no abre")
        sleep(8)
        busca(safari, ["Continue", "Not Now", "OK"], 1)?.tap()
        foto("\(nombre)-1-safari")
        compartir(nombre)
        sleep(3)
        foto("\(nombre)-3-compartir")
        var poner = busca(safari, ["Add to Home Screen"], 2)
        if poner == nil { contar("hoja", safari); busca(safari, ["View More", "More", "Show More"], 2)?.tap(); sleep(1); poner = busca(safari, ["Add to Home Screen"], 1) }
        for _ in 0..<5 where poner == nil { safari.swipeUp(); poner = busca(safari, ["Add to Home Screen"], 1) }
        if poner == nil { contar("sin poner", safari); foto("\(nombre)-3-sin-poner") }
        poner?.tap()
        sleep(3)
        foto("\(nombre)-4-poner")
        // "Add" sale en gris hasta que Safari trae el icono y el manifiesto.
        let anadir = safari.buttons["Add"].firstMatch
        if anadir.waitForExistence(timeout: 15) {
            let fin = Date().addingTimeInterval(60)
            while Date() < fin, !anadir.isEnabled || anadir.frame.isEmpty { usleep(500_000) }
            sleep(2)
            foto("\(nombre)-4-listo")
            // Por coordenadas: mientras la hoja sube, el botón todavía no se deja pulsar por su nombre.
            anadir.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
        } else { contar("sin add", safari) }
        sleep(3)
        XCUIDevice.shared.press(.home)
        let icono = casa.icons[nombre].firstMatch
        if !icono.waitForExistence(timeout: 15) { contar("casa", casa) }
        // Si la primera página está llena, el icono cae en la siguiente.
        for _ in 0..<4 where icono.exists && icono.frame.isEmpty { casa.swipeLeft(); sleep(1) }
        foto("\(nombre)-5-icono")
        XCTAssert(icono.exists, "No está el icono")
        icono.tap()
        // La página avisa cuando termina: aquí solo se espera, sin tocar nada.
        let fin = Date().addingTimeInterval(900)
        while Date() < fin, !FileManager.default.fileExists(atPath: "/tmp/mirar/\(puerto).fin") { sleep(1) }
        foto("\(nombre)-6-final")
        XCTAssertEqual(try? String(contentsOfFile: "/tmp/mirar/\(puerto).fin", encoding: .utf8), "bien")
        XCUIDevice.shared.press(.home)
        sleep(1)
    }
}
