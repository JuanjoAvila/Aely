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
        guard active, await allowed(prompt: true) else { call.resolve(); return }
        let target = call.getString("gotoTarget")
        let tag = call.getString("tag") ?? ""
        let key = "fuvy.instant." + (tag.isEmpty ? (target ?? body) : tag)
        let message = content(call.getString("title") ?? "Fuvy", body, target)
        try? await center.add(UNNotificationRequest(identifier: key, content: message, trigger: nil))
        call.resolve()
    }

    func replace(_ call: CAPPluginCall) async {
        active = call.getBool("ios") == true && call.getBool("signedOut") != true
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
        let before = Date()
        let candidates = rows.filter { (old[$0.key] ?? .infinity) > before.timeIntervalSince1970 }
        let ask = active && !ReceiptPlan.make(candidates, now: before, calendar: calendar).isEmpty
        let granted = await allowed(prompt: ask)
        let requests = await center.pendingNotificationRequests()
        let pending = Set(requests.map(\.identifier))
        let reserved = requests.filter { !$0.identifier.hasPrefix("fuvy.receipt.") }.count
        let now = Date()
        // Borrar el banner no borra el sello. Un aviso aún pendiente, rechazado o cancelado
        // antes de tiempo nunca cuenta como disparado.
        var times = ReceiptPlan.elapsed(old, pending: pending, now: now, allowed: granted && active)
        let unsent = rows.filter { times[$0.key] == nil }
        let plans = active && granted
            ? ReceiptPlan.make(unsent, now: now, calendar: calendar, reserved: reserved) : []
        let obsolete = ReceiptPlan.obsolete(pending, keeping: plans)
        if !obsolete.isEmpty { center.removePendingNotificationRequests(withIdentifiers: Array(obsolete)) }
        // Es frecuente que un cambio de estado repita el mismo calendario. Conservar
        // las solicitudes vigentes evita un hueco si iOS suspende la app a mitad de la cola.
        let updates = plans.filter { plan in
            let key = plan.receipt.key
            guard let request = requests.first(where: { $0.identifier == key }),
                  plan.unchanged(old, title: request.content.title, body: request.content.body,
                                 target: request.content.userInfo["goto"] as? String) else { return true }
            times[key] = old[key]
            return false
        }
        defaults.set(times, forKey: ledger)
        for plan in updates {
            let row = plan.receipt
            let message = content(row.title, row.body, "recibo|" + row.id)
            let parts = calendar.dateComponents([.calendar, .timeZone, .year, .month, .day, .hour, .minute], from: plan.fire)
            let trigger = plan.fire <= Date() ? nil : UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)
            do {
                try await center.add(UNNotificationRequest(identifier: row.key, content: message, trigger: trigger))
                times[row.key] = plan.fire.timeIntervalSince1970
                defaults.set(times, forKey: ledger)
            } catch {
                // Si falla una edición, tampoco puede llegar el importe o la fecha anterior.
                if pending.contains(row.key) { center.removePendingNotificationRequests(withIdentifiers: [row.key]) }
            }
        }
        // add solo confirma la aceptación. Una petición inmediata puede seguir pendiente.
        let waiting = await center.pendingNotificationRequests()
        let elapsed = ReceiptPlan.elapsed(times, pending: Set(waiting.map(\.identifier)),
                                          now: Date(), allowed: granted && active)
        call.resolve(["fired": ReceiptPlan.fired(rows, month: month, elapsed: elapsed)])
    }
}
