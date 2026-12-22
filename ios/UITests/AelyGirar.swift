import XCTest

// Tumba el iPad simulado y lo mantiene así mientras `arranque-video.py` abre y graba la app desde
// fuera: `simctl` no sabe girar. No abre la app, para que el arranque grabado sea en frío.
// Se entienden por ficheros en /tmp, que en un simulador es el del Mac.
final class AelyGirar: XCTestCase {
    func testMantenerTumbado() throws {
        let giro = URL(fileURLWithPath: "/tmp/aely-girar")
        // Al escritorio: si no, la grabación empieza con la pantalla en blanco de la propia prueba.
        XCUIDevice.shared.press(.home)
        sleep(2)
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(4)
        try Data().write(to: giro.appendingPathComponent("listo"))
        let tope = Date().addingTimeInterval(20 * 60)
        while Date() < tope && !FileManager.default.fileExists(atPath: giro.appendingPathComponent("fin").path) {
            sleep(1)
        }
        XCUIDevice.shared.orientation = .portrait
    }
}
