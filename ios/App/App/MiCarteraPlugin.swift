import Capacitor
import LocalAuthentication
import UIKit

final class FuvyViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        // Capacitor puede instalar su propio router después de didFinishLaunching.
        if let delegate = UIApplication.shared.delegate as? AppDelegate {
            delegate.installAlerts()
        }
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
            let target = PendingGoto.value
            PendingGoto.value = nil
            if let target = target { call.resolve(["goto": target]) }
            else { call.resolve() }
        }
    }

    @objc func setAlertData(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            LocalAlerts.shared.enqueue { await $0.replace(call) }
        }
    }

    @objc func saveToDownloads(_ call: CAPPluginCall) { call.unimplemented() }
}
