import XCTest

/// Recorre la app con toques de verdad. Necesita el servidor de pruebas en localhost:3000.
final class ToquesUITests: XCTestCase {
    override func setUp() { continueAfterFailure = false }

    private func que(_ app: XCUIApplication, _ comienzo: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@ AND enabled == true", comienzo)).firstMatch
    }

    @MainActor
    func testJugarSalirYVolver() {
        let app = XCUIApplication()
        app.launchEnvironment["SABICHOSO_URL"] = "http://localhost:3000"
        app.launch()

        // Sin nombre no se puede crear la sala, y lo dice.
        let crear = app.buttons["Crear una sala"]
        XCTAssertTrue(crear.waitForExistence(timeout: 30))
        crear.tap()
        XCTAssertTrue(app.staticTexts["Escribe tu nombre para que te reconozcan."].waitForExistence(timeout: 5))
        app.textFields["Tu nombre"].tap()
        app.textFields["Tu nombre"].typeText("Alejandro\n")

        // Un código que no existe.
        app.buttons["Tengo un código"].tap()
        let codigo = app.textFields["Código de la sala"]
        XCTAssertTrue(codigo.waitForExistence(timeout: 5))
        if !app.keyboards.firstMatch.exists { codigo.tap() }
        codigo.typeText("bbbb")
        app.buttons["Entrar a jugar"].tap()
        XCTAssertTrue(app.staticTexts["No existe esa sala. Revisa el código."].waitForExistence(timeout: 15))
        app.buttons["Mejor creo una sala"].tap()

        app.buttons["Cómo se juega"].tap()
        XCTAssertTrue(app.buttons["Listo"].waitForExistence(timeout: 5))
        app.buttons["Listo"].tap()

        crear.tap()
        let robots = app.buttons["Probar con robots"]
        XCTAssertTrue(robots.waitForExistence(timeout: 20))
        app.swipeUp()
        app.buttons["Mundo"].tap()
        XCTAssertTrue(app.buttons["Mundo"].isSelected, "No se eligió el paquete")
        app.buttons["15 minutos"].tap()
        robots.tap()
        let menu = app.buttons["Menú"]
        XCTAssertTrue(menu.waitForExistence(timeout: 15))

        // Se toca lo que vaya saliendo: el primer turno es propio y en el siguiente se apuesta por otra persona.
        var hechos: Set<String> = []
        let botones = ["¡YA!", "La sabe", "Media", "A: ", "¡Robar!", "¡Tirar!", "Digo"]
        let necesarios: Set<String> = ["Media", "A: ", "¡Tirar!", "La sabe", "¡YA!", "Digo"]
        let tope = Date().addingTimeInterval(260)
        while Date() < tope, !necesarios.isSubset(of: hechos) {
            for b in botones {
                let e = que(app, b)
                if e.exists, e.isHittable { e.tap(); hechos.insert(b) }
            }
        }
        XCTAssertTrue(necesarios.isSubset(of: hechos), "Solo se pudo tocar: \(hechos)")

        // Se cierra la app a mitad de partida y se vuelve al mismo sitio.
        app.terminate()
        app.launch()
        XCTAssertTrue(menu.waitForExistence(timeout: 25), "No volvió a la partida")

        menu.tap()
        let salir = app.buttons["Salir de la partida"]
        XCTAssertTrue(salir.waitForExistence(timeout: 5), "No se ve cómo salir")
        XCTAssertTrue(salir.isHittable, "Hay que deslizar para poder salir")
        salir.tap()
        let confirmar = app.alerts.buttons["Salir"]
        XCTAssertTrue(confirmar.waitForExistence(timeout: 5))
        confirmar.tap()
        XCTAssertTrue(crear.waitForExistence(timeout: 10))
    }
}
