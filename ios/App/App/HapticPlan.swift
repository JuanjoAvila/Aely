// Mismos límites que en el puente de Android, sin depender de un motor de vibración.
enum HapticPlan {
    typealias Step = (ms: Int, amplitude: Int)

    static func usage(_ name: String?) -> String {
        switch name {
        case "hardware": return "HARDWARE"
        case "media": return "MEDIA"
        case "unknown": return "UNKNOWN"
        default: return "TOUCH"
        }
    }

    static func edge(duration: Double?, amplitude: Double?) -> [Step] {
        func value(_ raw: Double?, _ fallback: Int, _ limit: Int) -> Int {
            guard let raw = raw, raw.isFinite else { return fallback }
            return Int(max(1, min(Double(limit), raw)).rounded())
        }
        return [(value(duration, 8, 100), value(amplitude, 30, 255))]
    }

    static func fill(timings: [Int]?, amplitudes: [Int]?, duration: Double?) -> [Step] {
        if let times = timings, let amps = amplitudes,
           times.count == amps.count, (1...120).contains(times.count),
           times.allSatisfy({ (1...200).contains($0) }), times.reduce(0, +) <= 3000,
           amps.contains(where: { $0 > 0 }) {
            return zip(times, amps).map { ($0.0, min(255, max(0, $0.1))) }
        }
        guard let raw = duration, raw.isFinite, raw >= 1 else { return [] }
        let ms = Int(min(1200, raw))
        let count = min(60, ms)
        return (0..<count).map { i in
            let segment = ms / count + (i < ms % count ? 1 : 0)
            let amp = 3 + Int((27 * Double(i) / Double(max(1, count - 1))).rounded())
            return (segment, amp)
        }
    }
}
