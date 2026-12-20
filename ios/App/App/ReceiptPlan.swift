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
    let fire: Date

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
            let parts = row.ym.split(separator: "-")
            guard parts.count == 2, let year = Int(parts[0]), let month = Int(parts[1]),
                  (1...12).contains(month), (1...31).contains(row.day),
                  let due = calendar.date(from: DateComponents(year: year, month: month, day: row.day, hour: 10)),
                  calendar.component(.day, from: due) == row.day,
                  let eve = calendar.date(byAdding: .day, value: -1, to: due),
                  eve >= calendar.startOfDay(for: now), seen.insert(row.key).inserted else { return nil }
            return ReceiptPlan(receipt: row, fire: max(eve, now))
        }
        let sorted = plans.sorted {
            $0.fire == $1.fire ? $0.receipt.key < $1.receipt.key : $0.fire < $1.fire
        }
        return Array(sorted.prefix(max(0, 64 - reserved)))
    }
}
