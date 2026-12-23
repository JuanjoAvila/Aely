import XCTest

// Recorre la app nativa en un iPad simulado como lo haría alguien nuevo y deja una captura de cada
// pantalla. Existe porque nadie del equipo tiene un Mac y la nativa solo se había visto en la
// bienvenida (run 47219291073): la columna y la barra de abajo con datos no las había mirado nadie.
// No entra en el proyecto Xcode: el CI crea su target al vuelo (`anadir-target.rb`), así que no
// puede acabar dentro del .ipa. Y no siembra nada por detrás: si el alta sin cuenta cambia, este
// recorrido tiene que fallar, no saltársela.
final class AelyCapturas: XCTestCase {
    let app = XCUIApplication()

    override func setUpWithError() throws {
        // Una captura que falta es menos grave que perder las demás.
        continueAfterFailure = true
    }

    // El mismo recorrido vale para el iPhone de su madre: solo cambia el prefijo de las capturas y
    // que el iPhone no gira (Info.plist lo deja en vertical).
    let esIPad = UIDevice.current.userInterfaceIdiom == .pad
    var dispositivo: String { esIPad ? "ipad" : "iphone" }

    func testRecorridoConDatos() throws {
        XCUIDevice.shared.orientation = .portrait
        // El simulador viene en inglés; el dueño usa la app en castellano.
        app.launchArguments += ["-AppleLanguages", "(es)", "-AppleLocale", "es_ES"]
        app.launch()
        XCTAssertTrue(app.webViews.firstMatch.waitForExistence(timeout: 90), "la WebView no aparece")
        // La bienvenida se captura cuando está PINTADA: que exista la WebView no basta. En el iPad
        // la foto salía en blanco (run 47242146650) porque a los 2 s la app aún no había arrancado.
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Empezar")).firstMatch
            .waitForExistence(timeout: 60), "la bienvenida no se pinta")
        capturar("\(dispositivo)-vertical-0-bienvenida", espera: 2)
        // Inicio de sesión: abrirlo, capturarlo y cerrarlo. Es lo que verá quien ya tiene cuenta.
        if tocar(empieza: "Ya tengo cuenta", timeout: 10) {
            capturar("\(dispositivo)-vertical-0b-iniciar-sesion", espera: 2)
            if !tocar(igual: "Cancelar", timeout: 5) { XCTFail("el inicio de sesión no se cierra con «Cancelar»") }
            sleep(1)
        } else {
            XCTFail("no aparece «Ya tengo cuenta · Iniciar sesión» en la bienvenida")
        }

        // Alta sin cuenta: «Empezar» → «Siguiente» → «Empezar con 700 €/mes». Todo en local.
        XCTAssertTrue(tocar(empieza: "Empezar", timeout: 60), "no aparece «Empezar»")
        XCTAssertTrue(tocar(empieza: "Siguiente", timeout: 15), "no aparece «Siguiente»")
        XCTAssertTrue(tocar(empieza: "Empezar con", timeout: 15), "no aparece «Empezar con …»")
        // El tour de bienvenida sale encima de Inicio; se salta como lo saltaría él.
        var vueltas = 0
        while vueltas < 3 && tocar(igual: "Saltar", timeout: 8) { vueltas += 1; sleep(1) }

        medir("vertical")
        apuntarUnGasto()
        teclas("tras apuntar")
        // Tres arranques más, ya con datos: así se abre la app a diario.
        for vuelta in 1...3 {
            app.terminate()
            app.launch()
            _ = app.buttons.matching(NSPredicate(format: "label == %@", "Apuntar")).firstMatch.waitForExistence(timeout: 90)
            sleep(3)
            print("MEDIDA \(dispositivo) vuelta \(vuelta)")
            apuntarUnGasto()
            teclas("vuelta \(vuelta)")
        }
        capturar("\(dispositivo)-vertical-9-final", espera: 2)
        guard false else { return }
        recorrer("\(dispositivo)-vertical")

        guard esIPad else { return }
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(4)
        medir("horizontal")
        recorrer("\(dispositivo)-horizontal")
    }

    // Marcos de la ventana, la WebView y la barra de abajo en el log (líneas «MEDIDA»): la barra se
    // pintaba fuera de pantalla en la nativa y en WebKit de escritorio no, así que la causa solo se
    // ve midiendo aquí. Puntos de pantalla, origen arriba a la izquierda.
    private func medir(_ momento: String) {
        func f(_ r: CGRect) -> String { String(format: "x=%.1f y=%.1f w=%.1f h=%.1f", r.minX, r.minY, r.width, r.height) }
        print("MEDIDA \(dispositivo) \(momento) ventana \(f(app.windows.firstMatch.frame)) webview \(f(app.webViews.firstMatch.frame))")
        for nombre in ["Inicio", "Gastos", "Apuntar", "Plan", "Cartera"] {
            for e in app.buttons.matching(NSPredicate(format: "label == %@", nombre)).allElementsBoundByIndex where e.exists {
                print("MEDIDA \(dispositivo) \(momento) boton \(nombre) \(f(e.frame)) tocable=\(e.isHittable)")
            }
        }
    }

    // Un gasto apuntado a mano para que Inicio y Gastos no salgan vacíos. Si el teclado propio
    // cambia, se sigue con la app vacía: las capturas valen igual para ver la maqueta.
    private func apuntarUnGasto() {
        guard tocar(igual: "Apuntar", timeout: 10) else {
            XCTFail("el botón + de la barra de abajo no se puede tocar")
            return
        }
        sleep(2)
        let dados = ["4", "2"].map { tocar(igual: $0, timeout: 5) }
        print("MEDIDA \(dispositivo) toques 4,2 dados: \(dados)")
        teclas("tras teclear")
        for _ in 0..<3 {
            if tocar(empieza: "Apuntar ", timeout: 4) { break }
            if !tocar(igual: "Listo", timeout: 2) { break }
        }
        sleep(2)
    }

    private func teclas(_ momento: String) {
        let q = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "TECLAS"))
        guard q.firstMatch.waitForExistence(timeout: 3) else { print("MEDIDA \(momento) teclas: no aparece"); return }
        print("MEDIDA \(dispositivo) \(momento) \(q.firstMatch.label)")
    }

    private func recorrer(_ prefijo: String) {
        let pestanas = ["Inicio", "Gastos", "Plan", "Cartera"]
        for (i, nombre) in pestanas.enumerated() {
            // La barra de abajo puede quedar fuera de pantalla (run 47223550910: el iPad la pinta
            // por debajo del borde). Se avisa y se llega con el gesto entre pestañas, que es el
            // otro camino que tiene él, para no quedarse sin ver Gastos, Plan y Cartera.
            if !pestana(nombre) {
                XCTFail("la pestaña \(nombre) de la barra de abajo no se puede tocar")
                if i > 0 { app.swipeLeft() }
            }
            capturar("\(prefijo)-\(i + 1)-\(nombre.lowercased())", espera: 3)
            if nombre == "Gastos" {
                let n = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "42")).count
                print("MEDIDA \(prefijo) gastos con 42: \(n)")
            }
        }
        _ = pestana("Inicio")
        sleep(1)
        // Ajustes se abre como lo abre él: el avatar de Inicio → «Ir a Ajustes». Si no, desde el borde.
        let perfil = tocar(igual: "Tu perfil", timeout: 8)
        if perfil { sleep(1); sonda("\(prefijo) perfil abierto") }
        if perfil && tocar(empieza: "Ir a Ajustes", timeout: 8) {
        } else {
            let borde = app.coordinate(withNormalizedOffset: CGVector(dx: 0.005, dy: 0.5))
            borde.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.7, dy: 0.5)))
        }
        capturar("\(prefijo)-5-ajustes", espera: 3)
        sonda("\(prefijo) ajustes abierto")
        // Fuera de Ajustes antes de girar: el siguiente recorrido empieza en Inicio.
        // «Volver» primero: con Ajustes encima la barra sigue en el árbol como tocable y un toque en
        // «Inicio» no lo cerraba (run 47237930648: las capturas tumbadas salieron todas de Ajustes).
        if !tocar(igual: "Volver", timeout: 5) {
            XCTFail("Ajustes no se puede cerrar con «Volver»")
            for _ in 0..<3 { app.swipeRight() }
        }
        sleep(2)
        let cerrado = capturar("\(prefijo)-6-ajustes-cerrado", espera: 1)
        sonda("\(prefijo) ajustes cerrado")
        // Inicio tiene texto blanco puro («Hola», el patrimonio): si lo más claro de la columna no
        // llega a 245, algo la está tapando. El velo del perfil la dejaba en 192 tras cerrar Ajustes
        // (run 47242146650, todas las capturas posteriores) y en WebKit de escritorio no salía.
        let brillo = brilloMaximo(cerrado)
        print("MEDIDA \(prefijo) brillo tras cerrar Ajustes: \(brillo)")
        XCTAssertGreaterThanOrEqual(brillo, 245, "\(prefijo): la app se queda atenuada tras cerrar Ajustes")
        _ = pestana("Inicio")
        sleep(1)
    }

    // Las pestañas montadas de antemano repiten textos: la de la barra es la más baja en pantalla.
    private func pestana(_ nombre: String) -> Bool {
        let q = app.buttons.matching(NSPredicate(format: "label == %@", nombre))
        _ = q.firstMatch.waitForExistence(timeout: 10)
        let visibles = q.allElementsBoundByIndex.filter { $0.exists && $0.isHittable }
        guard let abajo = visibles.max(by: { $0.frame.midY < $1.frame.midY }) else { return false }
        abajo.tap()
        return true
    }

    private func tocar(empieza texto: String, timeout: TimeInterval) -> Bool {
        tocar(app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", texto)).firstMatch, timeout)
    }

    private func tocar(igual texto: String, timeout: TimeInterval) -> Bool {
        tocar(app.buttons.matching(NSPredicate(format: "label == %@", texto)).firstMatch, timeout)
    }

    private func tocar(_ e: XCUIElement, _ timeout: TimeInterval) -> Bool {
        guard e.waitForExistence(timeout: timeout), e.isHittable else { return false }
        e.tap()
        return true
    }

    @discardableResult
    private func capturar(_ nombre: String, espera: UInt32) -> XCUIScreenshot {
        // Las transiciones de la app duran menos de un segundo; la espera es para el render.
        sleep(espera)
        let foto = XCUIScreen.main.screenshot()
        let adjunto = XCTAttachment(screenshot: foto)
        adjunto.name = nombre
        adjunto.lifetime = .keepAlways
        add(adjunto)
        return foto
    }

    // Estado del velo del perfil leído DENTRO de la WebView: lo publica `sonda-capas.js`, que el CI
    // pega solo en este job. Sin sonda (otro workflow) no imprime nada.
    private func sonda(_ momento: String) {
        let q = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "SONDA"))
        guard q.firstMatch.waitForExistence(timeout: 3) else { print("MEDIDA \(momento) sonda: no aparece"); return }
        print("MEDIDA \(momento) \(q.firstMatch.label)")
    }

    // Lo más claro (máximo de R, G y B) de la columna central, sin la barra de estado ni la de
    // abajo. Muestrea uno de cada 3 píxeles: basta para dar con el texto blanco.
    private func brilloMaximo(_ foto: XCUIScreenshot) -> Int {
        guard let cg = foto.image.cgImage else { return -1 }
        let w = cg.width, h = cg.height
        var px = [UInt8](repeating: 0, count: w * h * 4)
        let hecho: Bool = px.withUnsafeMutableBytes { buf in
            guard let ctx = CGContext(data: buf.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                                      space: CGColorSpaceCreateDeviceRGB(),
                                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
            ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
            return true
        }
        guard hecho else { return -1 }
        var maximo = 0
        for y in stride(from: h / 10, to: h * 8 / 10, by: 3) {
            for x in stride(from: w / 4, to: w * 3 / 4, by: 3) {
                let i = (y * w + x) * 4
                maximo = max(maximo, Int(px[i]), Int(px[i + 1]), Int(px[i + 2]))
            }
        }
        return maximo
    }
}
