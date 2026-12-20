import Capacitor
import UIKit

final class FuvyViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(MiCarteraPlugin())
    }
}

// El delegado puede recibir un destino antes de que exista la página. Todo en el hilo principal.
enum PendingGoto {
    static var value: String?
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

    @objc func bioAvailable(_ call: CAPPluginCall) { call.unimplemented() }

    @objc func bioVerify(_ call: CAPPluginCall) { call.unimplemented() }

    @objc func ensureNotifPerm(_ call: CAPPluginCall) { call.unimplemented() }

    @objc func showNotification(_ call: CAPPluginCall) { call.unimplemented() }

    @objc func consumeGoto(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let target = PendingGoto.value
            PendingGoto.value = nil
            if let target = target { call.resolve(["goto": target]) }
            else { call.resolve() }
        }
    }

    @objc func setAlertData(_ call: CAPPluginCall) { call.unimplemented() }

    @objc func saveToDownloads(_ call: CAPPluginCall) { call.unimplemented() }
}
