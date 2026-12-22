// Medir la app a 60 y a 120 Hz (22/12/2026). WebKit limita la página a unos 60 fotogramas dentro de
// una app y no hay forma pública de cambiarlo (WebKit 294338), así que esto toca una preferencia
// PRIVADA: no se puede publicar. Solo compila con la condición de prueba, y el CI corta si
// aparece algo de aquí en el .ipa normal.
#if FUVY_PRUEBA
import UIKit
import WebKit

final class Prueba120: NSObject, WKScriptMessageHandler {
    // La misma clave que el interruptor de Settings.bundle.
    private static let clave = "fuvyPruebaLimite60"
    private static let preferencia = "PreferPageRenderingUpdatesNear60FPSEnabled"

    private typealias Leer = @convention(c) (AnyObject, Selector, AnyObject) -> Bool
    private typealias Poner = @convention(c) (AnyObject, Selector, Bool, AnyObject) -> Void

    // Sin elegir nada, como de fábrica: con el límite puesto.
    private let limite60 = UserDefaults.standard.object(forKey: Prueba120.clave) as? Bool ?? true
    private var fallo: String?

    // Antes de crear la WebView: cambiarla con la página ya abierta puede no contar.
    func preparar(_ configuracion: WKWebViewConfiguration) {
        guard !limite60 else { return }
        let preferencias = configuracion.preferences
        guard let limite = buscarLimite() else { return }
        let poner = NSSelectorFromString("_setEnabled:forFeature:")
        guard preferencias.responds(to: poner), let metodo = preferencias.method(for: poner) else {
            fallo = "WKPreferences no tiene _setEnabled:forFeature:"
            return
        }
        unsafeBitCast(metodo, to: Poner.self)(preferencias, poner, false, limite)
    }

    // El estado se relee de la WebView ya creada: haber llamado al método no prueba que valga.
    func instalar(en webView: WKWebView) {
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        let puesto = leer(webView.configuration.preferences)
        if !limite60, puesto == true, fallo == nil { fallo = "al releerla, la preferencia sigue encendida" }
        let estado: [String: Any] = [
            "limite60": limite60,
            "aplicado": !limite60 && puesto == false,
            "leido": puesto.map { $0 as Any } ?? NSNull(),
            "error": fallo.map { $0 as Any } ?? NSNull(),
            "version": Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
        ]
        let controlador = webView.configuration.userContentController
        controlador.add(self, name: "fuvyPrueba")
        guard let datos = try? JSONSerialization.data(withJSONObject: estado),
              let json = String(data: datos, encoding: .utf8) else { return }
        controlador.addUserScript(WKUserScript(source: "window.FUVY_PRUEBA=\(json);",
                                               injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    func userContentController(_ controlador: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let cuerpo = message.body as? [String: Any],
              let valor = cuerpo["limite60"] as? Bool else { return }
        UserDefaults.standard.set(valor, forKey: Prueba120.clave)
        // Aparte de limite60, que sigue diciendo con qué se abrió ESTA vez.
        message.webView?.evaluateJavaScript("window.FUVY_PRUEBA.guardado=\(valor)", completionHandler: nil)
    }

    private func buscarLimite() -> NSObject? {
        let lista = NSSelectorFromString("_features")
        let clave = NSSelectorFromString("key")
        guard WKPreferences.responds(to: lista),
              let todas = WKPreferences.perform(lista)?.takeUnretainedValue() as? [NSObject] else {
            fallo = "WKPreferences no tiene _features"
            return nil
        }
        let limite = todas.first {
            $0.responds(to: clave) && $0.value(forKey: "key") as? String == Prueba120.preferencia
        }
        if limite == nil { fallo = "WebKit no lista \(Prueba120.preferencia)" }
        return limite
    }

    private func leer(_ preferencias: WKPreferences) -> Bool? {
        guard let limite = buscarLimite() else { return nil }
        let leer = NSSelectorFromString("_isEnabledForFeature:")
        guard preferencias.responds(to: leer), let metodo = preferencias.method(for: leer) else {
            if fallo == nil { fallo = "WKPreferences no tiene _isEnabledForFeature:" }
            return nil
        }
        return unsafeBitCast(metodo, to: Leer.self)(preferencias, leer, limite)
    }
}
#endif
