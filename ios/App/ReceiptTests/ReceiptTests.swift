import XCTest

final class ReceiptTests: XCTestCase {
    private var calendar: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "Europe/Madrid")!
        return c
    }

    private func date(_ month: Int, _ day: Int, _ hour: Int = 10) -> Date {
        calendar.date(from: DateComponents(year: 2026, month: month, day: day, hour: hour))!
    }

    private func row(_ ym: String, _ day: Int, _ id: String = "r") -> Receipt {
        Receipt(id: id, ym: ym, day: day, title: "", body: "")
    }

    func testBankReturn() {
        XCTAssertEqual(bankReturn(URL(string: "micartera://bank?ok=1")!), "bank|ok")
        XCTAssertEqual(bankReturn(URL(string: "micartera://bank?msg=confirm%3Aabc")!), "bank|error|confirm:abc")
        XCTAssertEqual(bankReturn(URL(string: "micartera://bank?msg=")!), "bank|ok")
        XCTAssertEqual(bankReturn(URL(string: "micartera://bank?msg=caducado")!), "bank|error|caducado")
        XCTAssertNil(bankReturn(URL(string: "micartera://other?ok=1")!))
        XCTAssertNil(bankReturn(URL(string: "https://bank?ok=1")!))
    }

    // Mismo recorrido que el plugin: cada hoja devuelve su aviso de cierre y el test lo repite.
    private final class ExportDesk {
        private var queue = ExportQueue<String>()
        private(set) var closes: [() -> Void] = []
        private(set) var presented: [String] = []
        private(set) var ended: [String] = []

        func save(_ item: String) { if queue.add(item) { present() } }

        private func present() {
            guard let item = queue.first else { return }
            let closing = SingleClose()
            presented.append(item)
            closes.append {
                guard closing.begin() else { return }
                self.ended.append(item)
                if self.queue.advance() { self.present() }
            }
        }
    }

    func testExportClosedTwiceEndsOnce() {
        let desk = ExportDesk()
        desk.save("a")
        desk.closes[0]()
        desk.closes[0]()
        XCTAssertEqual(desk.ended, ["a"])
        desk.save("b")
        XCTAssertEqual(desk.presented, ["a", "b"])
    }

    func testSecondExportSurvivesDoubleClose() {
        let desk = ExportDesk()
        desk.save("a")
        desk.save("b")
        XCTAssertEqual(desk.presented, ["a"])
        desk.closes[0]()
        desk.closes[0]()
        XCTAssertEqual(desk.presented, ["a", "b"])
        XCTAssertEqual(desk.ended, ["a"])
        desk.closes[1]()
        XCTAssertEqual(desk.ended, ["a", "b"])
    }

    func testAdvanceEmptyExportQueue() {
        var queue = ExportQueue<String>()
        XCTAssertFalse(queue.advance())
        XCTAssertNil(queue.first)
        XCTAssertTrue(queue.add("a"))
    }

    func testColdLaunchDestinations() {
        let confirm = "bank|error|confirm:" + String(repeating: "x", count: 43)
        for pair in [[confirm, "recibo|r"], ["recibo|r", confirm]] {
            var pending = PendingDestinations()
            XCTAssertTrue(pending.isEmpty)
            for target in pair { pending.put(target) }
            pending.put("bank|ok")
            XCTAssertEqual(pending.take(), confirm)
            XCTAssertFalse(pending.isEmpty)
            XCTAssertEqual(pending.take(), "recibo|r")
            XCTAssertTrue(pending.isEmpty)
            XCTAssertNil(pending.take())
        }
    }

    func testHapticInput() {
        let standard = HapticPlan.edge(duration: .nan, amplitude: nil)
        XCTAssertEqual(standard.first?.ms, 8)
        XCTAssertEqual(standard.first?.amplitude, 30)
        let limited = HapticPlan.edge(duration: 500, amplitude: -5)
        XCTAssertEqual(limited.first?.ms, 100)
        XCTAssertEqual(limited.first?.amplitude, 1)
        XCTAssertEqual(HapticPlan.usage("hardware"), "HARDWARE")
        XCTAssertEqual(HapticPlan.usage("media"), "MEDIA")
        XCTAssertEqual(HapticPlan.usage("unknown"), "UNKNOWN")
        XCTAssertEqual(HapticPlan.usage("other"), "TOUCH")
        XCTAssertEqual(HapticPlan.usage(nil), "TOUCH")
    }

    func testHapticWaveAndFallback() {
        let wave = HapticPlan.fill(timings: [2, 10, 5], amplitudes: [4, -1, 300], duration: nil)
        XCTAssertEqual(wave.map { $0.ms }, [2, 10, 5])
        XCTAssertEqual(wave.map { $0.amplitude }, [4, 0, 255])
        let limit = Array(repeating: 25, count: 120)
        XCTAssertEqual(HapticPlan.fill(timings: limit, amplitudes: limit, duration: nil).count, 120)
        for invalid in [limit + [1], [0], [201], Array(repeating: 26, count: 120)] {
            XCTAssertTrue(HapticPlan.fill(timings: invalid, amplitudes: invalid, duration: nil).isEmpty)
        }
        XCTAssertTrue(HapticPlan.fill(timings: [1], amplitudes: [0], duration: .infinity).isEmpty)
        let ramp = HapticPlan.fill(timings: [1], amplitudes: [], duration: 1500)
        XCTAssertEqual(ramp.count, 60)
        XCTAssertEqual(ramp.reduce(0) { $0 + $1.ms }, 1200)
        XCTAssertEqual(ramp.first?.amplitude, 3)
        XCTAssertEqual(ramp.last?.amplitude, 30)
    }

    func testEve() {
        let rows = [row("2026-03", 31)]
        for hour in [8, 10, 12] {
            let plan = ReceiptPlan.make(rows, now: date(3, 30, hour), calendar: calendar)
            XCTAssertEqual(plan.first?.fire, date(3, 30, max(10, hour)))
        }
        XCTAssertTrue(ReceiptPlan.make(rows, now: date(3, 31, 8), calendar: calendar).isEmpty)
    }

    func testCivilDates() {
        // Marzo contiene dos recibos distintos. Solo se debe deduplicar el de octubre.
        let rows = [row("2027-01", 1), row("2026-02", 31), row("2026-03", 1, "first"),
                    row("2026-03", 30, "second"), row("2026-10", 26), row("2026-10", 26)]
        let plan = ReceiptPlan.make(rows, now: date(1, 1), calendar: calendar)
        XCTAssertEqual(plan.map { $0.receipt.id }, ["first", "second", "r", "r"])
        XCTAssertEqual(plan.map(\.fire), [date(2, 28), date(3, 29), date(10, 25), date(12, 31)])
        // El cambio cae entre la víspera y el vencimiento.
        let shifts = [row("2026-03", 29), row("2026-10", 25)]
        XCTAssertEqual(ReceiptPlan.make(shifts, now: date(1, 1), calendar: calendar).map(\.fire),
                       [date(3, 28), date(10, 24)])
    }

    func testLedger() {
        let now = date(3, 30)
        let t = now.timeIntervalSince1970
        let dates = ["past": t - 10, "future": t + 10, "pending": t, "expired": t - 40 * 86400]
        XCTAssertTrue(ReceiptPlan.elapsed(dates, pending: [], now: now, allowed: false).isEmpty)
        let ledger = ReceiptPlan.elapsed(dates, pending: ["pending"], now: now, allowed: true)
        XCTAssertEqual(ledger, ["past": t - 10])
    }

    func testCapacity() {
        let rows = (0..<70).map { row("2026-06", 20, String($0)) } + [row("2026-06", 2)]
        let plan = ReceiptPlan.make(rows, now: date(6, 1, 8), calendar: calendar)
        XCTAssertEqual(plan.count, 64)
        XCTAssertEqual(plan.first?.fire, date(6, 1))
        XCTAssertEqual(ReceiptPlan.make(rows, now: date(6, 1), calendar: calendar, reserved: 3).count, 61)
        XCTAssertTrue(ReceiptPlan.make(rows, now: date(6, 1), calendar: calendar, reserved: 64).isEmpty)
    }

    func testReplace() {
        let rows = [row("2026-03", 31), row("2026-04", 1), row("2026-04", 5, "new")]
        let plans = ReceiptPlan.make(rows, now: date(3, 29), calendar: calendar)
        let paid = row("2026-04", 6, "paid").key
        let old = [rows[0].key: date(3, 30).timeIntervalSince1970,
                   rows[1].key: date(4, 3).timeIntervalSince1970,
                   paid: date(4, 5).timeIntervalSince1970]
        let pending = Set(old.keys).union(["fuvy.instant.banks"])
        XCTAssertEqual(ReceiptPlan.obsolete(pending, keeping: plans), [paid])
        XCTAssertEqual(ReceiptPlan.obsolete(pending, keeping: []), Set(old.keys))
        XCTAssertTrue(plans[0].unchanged(old, title: "", body: "", target: "recibo|r"))
        XCTAssertFalse(plans[0].unchanged(old, title: "", body: "edited", target: "recibo|r"))
        XCTAssertFalse(plans[1].unchanged(old, title: "", body: "", target: "recibo|r"))
        XCTAssertFalse(plans[2].unchanged(old, title: "", body: "", target: "recibo|new"))
    }

    func testFiredOnlyInItsMonth() {
        let march = row("2026-03", 31), april = row("2026-04", 1)
        let rows = [march, march, april]
        let old = [march.key: date(3, 30).timeIntervalSince1970, april.key: date(3, 31).timeIntervalSince1970]
        let elapsed = ReceiptPlan.elapsed(old, pending: [], now: date(3, 30, 11), allowed: true)
        XCTAssertEqual(ReceiptPlan.fired(rows, month: "2026-03", elapsed: elapsed), ["r"])
        XCTAssertEqual(ReceiptPlan.fired(rows, month: "2026-04", elapsed: elapsed), [])
        let waiting = ReceiptPlan.elapsed(old, pending: [march.key], now: date(3, 30, 11), allowed: true)
        XCTAssertEqual(ReceiptPlan.fired(rows, month: "2026-03", elapsed: waiting), [])
    }

    func testLeapYearAndInvalidMonth() {
        let leap = calendar.date(from: DateComponents(year: 2028, month: 2, day: 29, hour: 10))!
        let rows = [row("2028-03", 1), row("2027-02", 29), row("2027--03", 1), row("2027-13", 1)]
        XCTAssertEqual(ReceiptPlan.make(rows, now: date(1, 1), calendar: calendar).map(\.fire), [leap])
    }
}
