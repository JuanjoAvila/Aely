import Capacitor
import CoreHaptics
import UIKit

@objc(AelyHapticsPlugin)
public final class AelyHapticsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AelyHapticsPlugin"
    public let jsName = "AelyHaptics"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "edge", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "fill", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "info", returnType: CAPPluginReturnPromise)
    ]

    private var engine: CHHapticEngine?
    private var player: CHHapticPatternPlayer?
    private let supported = CHHapticEngine.capabilitiesForHardware().supportsHaptics
    private let api = ProcessInfo.processInfo.operatingSystemVersion.majorVersion

    @objc func info(_ call: CAPPluginCall) {
        #if DEBUG
        let debug = true
        #else
        let debug = false
        #endif
        call.resolve(["debug": debug, "api": api, "supportsHaptics": supported])
    }

    private typealias Step = (ms: Int, amplitude: Int)

    private func value(_ call: CAPPluginCall, _ key: String, _ fallback: Int, _ maxValue: Int) -> Int {
        guard let n = call.getDouble(key), n.isFinite else { return fallback }
        return max(1, Int(min(Double(maxValue), max(0, n)).rounded()))
    }

    @objc func edge(_ call: CAPPluginCall) {
        play(call, [(value(call, "durationMs", 8, 100), value(call, "amplitude", 30, 255))], edge: true)
    }

    @objc func fill(_ call: CAPPluginCall) {
        if let times = call.getArray("timings") as? [Int],
           let amps = call.getArray("amplitudes") as? [Int],
           times.count == amps.count, (1...120).contains(times.count),
           times.allSatisfy({ (1...200).contains($0) }), times.reduce(0, +) <= 3000,
           amps.contains(where: { $0 > 0 }) {
            let steps: [Step] = zip(times, amps).map { ($0.0, min(255, max(0, $0.1))) }
            play(call, steps, edge: false)
            return
        }
        let raw = call.getDouble("durationMs") ?? 0
        let duration = raw.isFinite ? Int(max(0, min(1200, raw))) : 0
        let count = min(60, duration)
        var steps: [Step] = []
        for i in 0..<count {
            let ms = duration / count + (i < duration % count ? 1 : 0)
            let amp = 3 + Int((27 * Double(i) / Double(max(1, count - 1))).rounded())
            steps.append((ms, amp))
        }
        play(call, steps, edge: false)
    }

    private func prepare() throws -> CHHapticEngine {
        if let engine = engine { return engine }
        let motor = try CHHapticEngine()
        motor.playsHapticsOnly = true
        motor.stoppedHandler = { [weak self] _ in
            DispatchQueue.main.async { self?.player = nil }
        }
        motor.resetHandler = { [weak self] in
            DispatchQueue.main.async { self?.restart() }
        }
        NotificationCenter.default.addObserver(self, selector: #selector(restart),
                                               name: UIApplication.didBecomeActiveNotification, object: nil)
        engine = motor
        return motor
    }

    @objc private func restart() {
        player = nil
        if UIApplication.shared.applicationState == .active { try? engine?.start() }
    }

    private func play(_ call: CAPPluginCall, _ steps: [Step], edge: Bool) {
        DispatchQueue.main.async {
            var elapsed = 0, on = 0
            var events: [CHHapticEvent] = []
            if self.supported && UIApplication.shared.applicationState == .active {
                for step in steps {
                    if step.amplitude > 0 {
                        let strength = (60 + 195 * Float(step.amplitude - 1) / 254) / 255
                        let intensity = CHHapticEventParameter(parameterID: .hapticIntensity, value: strength)
                        events.append(CHHapticEvent(eventType: .hapticContinuous, parameters: [intensity],
                                                   relativeTime: Double(elapsed) / 1000, duration: Double(step.ms) / 1000))
                        on += step.ms
                    }
                    elapsed += step.ms
                }
            }
            if !events.isEmpty {
                do {
                    let motor = try self.prepare()
                    // start es idempotente y cubre una parada entre el regreso y el gesto.
                    try motor.start()
                    let pattern = try CHHapticPattern(events: events, parameters: [])
                    let player = try motor.makePlayer(with: pattern)
                    try player.start(atTime: CHHapticTimeImmediate)
                    self.player = player
                } catch { on = 0 }
            }
            // usage es un atributo de Android. Se devuelve como diagnóstico, sin cambiar el audio.
            let usage = call.getString("usage") ?? "touch"
            call.resolve(["path": on > 0 ? "WAVEFORM" : "NONE", "api": self.api,
                          "amplitudeControl": self.supported, "onMs": on, "continuous": !edge && on > 0,
                          "tunable": true, "shaped": true, "usage": usage.uppercased()])
        }
    }
}
