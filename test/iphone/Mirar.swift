import XCTest

/// Instala la web desde Safari, como lo haría una persona, y la abre desde su icono. El recorrido lo hace la propia página.
final class Mirar: XCTestCase {
    private let casa = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    private let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")

    override func setUp() { continueAfterFailure = true }
    func test1Publicada() { recorrer(puerto: 3000, nombre: "Sabichoso") }
    func test2Encima() { recorrer(puerto: 3002, nombre: "Encima") }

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
                    if let e = q.matching(p).allElementsBoundByIndex.first(where: { $0.exists && $0.isHittable }) { return e }
                }
            }
            usleep(300_000)
        } while Date() < fin
        return nil
    }

    private func recorrer(puerto: Int, nombre: String) {
        XCUIDevice.shared.system.open(URL(string: "http://localhost:\(puerto)/")!)
        XCTAssert(safari.wait(for: .runningForeground, timeout: 60), "Safari no abre")
        sleep(8)
        busca(safari, ["Continue", "Not Now", "OK"], 1)?.tap()
        foto("\(nombre)-1-safari")
        if let b = busca(safari, ["ShareButton", "Share"], 2) {
            b.tap()
        } else {
            contar("barra", safari)
            busca(safari, ["MoreMenuButton", "More", "PageMenuButton", "Page Menu", "PageFormatMenuButton"], 3)?.tap()
            sleep(2)
            foto("\(nombre)-2-menu")
            contar("menu", safari)
            busca(safari, ["Share"], 4)?.tap()
        }
        sleep(3)
        foto("\(nombre)-3-compartir")
        var poner = busca(safari, ["Add to Home Screen"], 2)
        if poner == nil { contar("hoja", safari); busca(safari, ["View More", "More", "Show More"], 2)?.tap(); sleep(1); poner = busca(safari, ["Add to Home Screen"], 1) }
        for _ in 0..<5 where poner == nil { safari.swipeUp(); poner = busca(safari, ["Add to Home Screen"], 1) }
        if poner == nil { contar("sin poner", safari); foto("\(nombre)-3-sin-poner") }
        poner?.tap()
        sleep(3)
        foto("\(nombre)-4-poner")
        if let b = busca(safari, ["Add"], 5) { b.tap() } else { contar("sin add", safari) }
        sleep(3)
        XCUIDevice.shared.press(.home)
        let icono = casa.icons[nombre].firstMatch
        if !icono.waitForExistence(timeout: 15) { contar("casa", casa) }
        foto("\(nombre)-5-icono")
        XCTAssert(icono.exists, "No está el icono")
        icono.tap()
        // La página avisa cuando termina: aquí solo se espera, sin tocar nada.
        let fin = Date().addingTimeInterval(170)
        while Date() < fin, !FileManager.default.fileExists(atPath: "/tmp/mirar/\(puerto).fin") { sleep(1) }
        foto("\(nombre)-6-final")
        XCTAssertEqual(try? String(contentsOfFile: "/tmp/mirar/\(puerto).fin", encoding: .utf8), "bien")
        XCUIDevice.shared.press(.home)
        sleep(1)
    }
}
