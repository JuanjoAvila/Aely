import Capacitor
import UserNotifications

// Una cola para la operación completa: un actor por sí solo permite intercalar dos
// sustituciones mientras una está esperando al centro o al diálogo del sistema.
@MainActor
final class LocalAlerts {
    static let shared = LocalAlerts()
    private let center = UNUserNotificationCenter.current()
    private let ledger = "fuvy.receipt.v1"
    private var tail: Task<Void, Never>?
    private var active = false

    func enqueue(_ work: @escaping @MainActor (LocalAlerts) async -> Void) {
        let previous = tail
        tail = Task {
            await previous?.value
            await work(self)
        }
    }

    private func allowed(prompt: Bool) async -> Bool {
        let settings = await center.notificationSettings()
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral: return true
        case .notDetermined where prompt:
            return (try? await center.requestAuthorization(options: [.alert, .sound])) == true
        default: return false
        }
    }

    func permission(_ call: CAPPluginCall) async {
        _ = await allowed(prompt: active)
        call.resolve()
    }

    private func content(_ title: String, _ body: String, _ target: String?) -> UNMutableNotificationContent {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        if let target = target { content.userInfo = ["goto": target] }
        return content
    }

    func show(_ call: CAPPluginCall) async {
        guard let body = call.getString("body"), !body.isEmpty else { call.reject("body"); return }
        guard await allowed(prompt: active) else { call.resolve(); return }
        let target = call.getString("gotoTarget")
        let tag = call.getString("tag") ?? ""
        let key = "fuvy.instant." + (tag.isEmpty ? (target ?? body) : tag)
        let message = content(call.getString("title") ?? "Fuvy", body, target)
        try? await center.add(UNNotificationRequest(identifier: key, content: message, trigger: nil))
        call.resolve()
    }

    func replace(_ call: CAPPluginCall) async {
        active = call.getBool("ios") == true
        let month = call.getString("ym") ?? ""
        let sent = Set(call.getArray("fired") as? [String] ?? [])
        let rows = (call.getArray("charges") as? [JSObject] ?? []).compactMap { data -> Receipt? in
            guard let id = data["id"] as? String, !id.isEmpty, let day = data["day"] as? Int,
                  let text = data["generic"] as? JSObject,
                  let title = text["title"] as? String, let body = text["body"] as? String,
                  data["sent"] as? Bool != true else { return nil }
            let ym = data["ym"] as? String ?? month
            if ym == month && sent.contains(id) { return nil }
            return Receipt(id: id, ym: ym, day: day, title: title, body: body)
        }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .current
        let defaults = UserDefaults.standard
        // Solo se retienen fechas de solicitudes aceptadas. El identificador incluye mes e id.
        let old = defaults.dictionary(forKey: ledger) as? [String: Double] ?? [:]
        let candidates = rows.filter { (old[$0.key] ?? .infinity) > Date().timeIntervalSince1970 }
        let ask = active && !ReceiptPlan.make(candidates, now: Date(), calendar: calendar).isEmpty
        let granted = await allowed(prompt: ask)
        let requests = await center.pendingNotificationRequests()
        let own = requests.map(\.identifier).filter { $0.hasPrefix("fuvy.receipt.") }
        if !own.isEmpty { center.removePendingNotificationRequests(withIdentifiers: own) }
        let now = Date()
        let stamp = now.timeIntervalSince1970
        // Borrar el banner no borra el sello. Un aviso aún pendiente, rechazado o cancelado
        // antes de tiempo nunca cuenta como disparado.
        var times = ReceiptPlan.elapsed(old, pending: Set(own), now: now,
                                        allowed: granted && call.getBool("signedOut") != true)
        defaults.set(times, forKey: ledger)
        if granted && active {
            let unsent = rows.filter { times[$0.key] == nil }
            let plans = ReceiptPlan.make(unsent, now: now, calendar: calendar, reserved: requests.count - own.count)
            for plan in plans {
                let row = plan.receipt
                let message = content(row.title, row.body, "recibo|" + row.id)
                let parts = calendar.dateComponents([.calendar, .timeZone, .year, .month, .day, .hour, .minute], from: plan.fire)
                let trigger = plan.fire <= Date() ? nil : UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)
                do {
                    try await center.add(UNNotificationRequest(identifier: row.key, content: message, trigger: trigger))
                    times[row.key] = plan.fire.timeIntervalSince1970
                    defaults.set(times, forKey: ledger)
                } catch { continue }
            }
        }
        let fired = rows.filter { $0.ym == month && (times[$0.key] ?? .infinity) <= stamp }
        call.resolve(["fired": fired.map(\.id)])
    }
}
