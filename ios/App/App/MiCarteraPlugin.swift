import Capacitor
import LocalAuthentication
import UIKit
#if FUVY_PRUEBA
import WebKit
#endif

final class FuvyViewController: CAPBridgeViewController {
    #if FUVY_PRUEBA
    private let prueba120 = Prueba120()

    override func webViewConfiguration(for instanceConfiguration: InstanceConfiguration) -> WKWebViewConfiguration {
        let configuracion = super.webViewConfiguration(for: instanceConfiguration)
        prueba120.preparar(configuracion)
        return configuracion
    }
    #endif

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        // Capacitor puede instalar su propio router después de didFinishLaunching.
        if let delegate = UIApplication.shared.delegate as? AppDelegate {
            delegate.installAlerts()
        }
        let plugin = MiCarteraPlugin()
        bridge?.registerPluginInstance(plugin)
        PendingGoto.plugin = plugin
        bridge?.registerPluginInstance(AelyHapticsPlugin())
        #if FUVY_PRUEBA
        if let webView = webView { prueba120.instalar(en: webView) }
        #endif
    }
}

// El delegado puede recibir un destino antes de que exista la página. Todo en el hilo principal.
enum PendingGoto {
    static weak var plugin: MiCarteraPlugin?
    private static var pending = PendingDestinations()

    static func put(_ target: String) {
        let wasEmpty = pending.isEmpty
        pending.put(target)
        if wasEmpty { signalIfNeeded() }
    }

    static func take() -> String? {
        let target = pending.take()
        signalIfNeeded()
        return target
    }

    private static func signalIfNeeded() {
        // Solo la señal cruza el evento. El contenido tiene un único consumidor.
        if !pending.isEmpty { plugin?.notifyListeners("gotoReady", data: [:], retainUntilConsumed: true) }
    }
}

@objc(MiCarteraPlugin)
public final class MiCarteraPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MiCarteraPlugin"
    public let jsName = "MiCartera"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "bioAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bioVerify", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ensureNotifPerm", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showNotification", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "consumeGoto", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setAlertData", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveToDownloads", returnType: CAPPluginReturnPromise)
    ]

    @objc func bioAvailable(_ call: CAPPluginCall) {
        let context = LAContext()
        call.resolve(["available": context.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)])
    }

    @objc func bioVerify(_ call: CAPPluginCall) {
        let context = LAContext()
        let reason = Bundle.main.object(forInfoDictionaryKey: "FuvyUnlock") as? String ?? "Fuvy"
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { success, error in
            if success { call.resolve(["ok": true]) }
            else { call.reject(error?.localizedDescription ?? reason) }
        }
    }

    @objc func ensureNotifPerm(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            LocalAlerts.shared.enqueue { await $0.permission(call) }
        }
    }

    @objc func showNotification(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            LocalAlerts.shared.enqueue { await $0.show(call) }
        }
    }

    @objc func consumeGoto(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let target = PendingGoto.take() { call.resolve(["goto": target]) }
            else { call.resolve([:]) }
        }
    }

    @objc func setAlertData(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            LocalAlerts.shared.enqueue { await $0.replace(call) }
        }
    }

    private var exports = ExportQueue<CAPPluginCall>()

    @objc func saveToDownloads(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.exports.add(call) { self.presentExport() }
        }
    }

    private func nextExport() {
        if exports.advance() { DispatchQueue.main.async { self.presentExport() } }
    }

    private func presentExport() {
        guard let call = exports.first else { return }
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        let raw = call.getString("data") ?? ""
        let base64 = raw.hasPrefix("data:") ? String(raw.drop(while: { $0 != "," }).dropFirst()) : raw
        let name = ((call.getString("name") ?? "Fuvy.bin") as NSString).lastPathComponent
        guard let presenter = bridge?.viewController, presenter.view.window != nil,
              presenter.presentedViewController == nil,
              !["", "/", ".", ".."].contains(name),
              let data = Data(base64Encoded: base64), !data.isEmpty else {
            call.reject("ios_share_error")
            nextExport()
            return
        }
        let file = folder.appendingPathComponent(name)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
            try data.write(to: file, options: [.atomic, .completeFileProtection])
        } catch {
            try? FileManager.default.removeItem(at: folder)
            call.reject("ios_share_error")
            nextExport()
            return
        }
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        if let popover = sheet.popoverPresentationController {
            let bounds = presenter.view.bounds
            popover.sourceView = presenter.view
            popover.sourceRect = CGRect(x: bounds.midX, y: bounds.midY, width: 1, height: 1)
            popover.permittedArrowDirections = []
        }
        let closing = SingleClose()
        sheet.completionWithItemsHandler = { [weak self, weak sheet] _, completed, _, error in
            // Una respuesta y un avance por hoja: un segundo aviso se comería la siguiente.
            guard closing.begin() else { return }
            try? FileManager.default.removeItem(at: folder)
            // Una extensión puede comunicar la cancelación como NSError. La ruta temporal
            // nunca es la dirección del destino elegido en Archivos u otra aplicación.
            if let failure = error as NSError?,
               !(failure.domain == NSCocoaErrorDomain && failure.code == NSUserCancelledError) {
                call.reject("ios_share_error")
            } else if completed && error == nil {
                call.resolve(["ok": true, "name": name, "inDownloads": false, "uri": NSNull()])
            } else {
                call.resolve(["ok": false, "cancelled": true])
            }
            // Esperar al cierre antes de presentar la segunda hoja, incluso con el mismo nombre.
            DispatchQueue.main.async {
                if let sheet = sheet, sheet.isBeingDismissed,
                   let transition = sheet.transitionCoordinator,
                   transition.animate(alongsideTransition: nil, completion: { _ in self?.nextExport() }) { return }
                if let sheet = sheet, sheet.presentingViewController != nil {
                    sheet.dismiss(animated: true) { self?.nextExport() }
                } else { self?.nextExport() }
            }
        }
        presenter.present(sheet, animated: true)
    }
}
