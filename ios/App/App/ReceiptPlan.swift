import Foundation

struct Receipt {
    let id: String
    let ym: String
    let day: Int
    let title: String
    let body: String
    var key: String { "fuvy.receipt.\(ym).\(id)" }
}

struct ReceiptPlan {
    let receipt: Receipt
    let eve: Date
    let fire: Date

    // Un pago o un borrado quita su solicitud. Una edición se sustituye con el
    // mismo identificador. No hay que desarmar el resto al volver a primer plano.
    static func obsolete(_ pending: Set<String>, keeping plans: [ReceiptPlan]) -> Set<String> {
        let wanted = Set(plans.map { $0.receipt.key })
        return pending.filter { $0.hasPrefix("fuvy.receipt.") && !wanted.contains($0) }
    }

    func unchanged(_ dates: [String: Double], title: String, body: String, target: String?) -> Bool {
        guard let sent = dates[receipt.key], target == "recibo|" + receipt.id,
              title == receipt.title, body == receipt.body else { return false }
        // Al pasar las 10, una entrega inmediata aún en tránsito no se vuelve a pedir.
        return sent >= eve.timeIntervalSince1970 && sent <= fire.timeIntervalSince1970
    }

    static func fired(_ rows: [Receipt], month: String, elapsed: [String: Double]) -> [String] {
        var seen = Set<String>()
        return rows.filter {
            $0.ym == month && elapsed[$0.key] != nil && seen.insert($0.id).inserted
        }.map(\.id)
    }

    // Sin permiso no se da por entregado un aviso solo porque haya vencido.
    // Conservar un mes de sellos basta incluso cuando la persona quitó el banner.
    static func elapsed(_ dates: [String: Double], pending: Set<String>, now: Date,
                        allowed: Bool) -> [String: Double] {
        guard allowed else { return [:] }
        let stamp = now.timeIntervalSince1970
        return dates.filter {
            !pending.contains($0.key) && $0.value <= stamp && stamp - $0.value < 35 * 86400
        }
    }

    // Restar 24 horas cambia la hora de pared al entrar o salir del horario de verano.
    static func make(_ rows: [Receipt], now: Date, calendar: Calendar,
                     reserved: Int = 0) -> [ReceiptPlan] {
        var seen = Set<String>()
        let plans = rows.compactMap { row -> ReceiptPlan? in
            let parts = row.ym.split(separator: "-", omittingEmptySubsequences: false)
            guard parts.count == 2, parts[0].count == 4, parts[1].count == 2,
                  let year = Int(parts[0]), year > 0, let month = Int(parts[1]),
                  (1...12).contains(month), (1...31).contains(row.day),
                  let due = calendar.date(from: DateComponents(year: year, month: month, day: row.day, hour: 10)),
                  calendar.component(.day, from: due) == row.day,
                  let eve = calendar.date(byAdding: .day, value: -1, to: due),
                  eve >= calendar.startOfDay(for: now), seen.insert(row.key).inserted else { return nil }
            return ReceiptPlan(receipt: row, eve: eve, fire: max(eve, now))
        }
        let sorted = plans.sorted {
            $0.fire == $1.fire ? $0.receipt.key < $1.receipt.key : $0.fire < $1.fire
        }
        return Array(sorted.prefix(max(0, 64 - reserved)))
    }
}
