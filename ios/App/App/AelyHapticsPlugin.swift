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

    @objc func edge(_ call: CAPPluginCall) {
        let steps = HapticPlan.edge(duration: call.getDouble("durationMs"), amplitude: call.getDouble("amplitude"))
        play(call, steps, edge: true)
    }

    @objc func fill(_ call: CAPPluginCall) {
        let steps = HapticPlan.fill(timings: call.getArray("timings") as? [Int],
                                    amplitudes: call.getArray("amplitudes") as? [Int],
                                    duration: call.getDouble("durationMs"))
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
        NotificationCenter.default.addObserver(self, selector: #selector(onActive(_:)),
                                               name: UIApplication.didBecomeActiveNotification, object: nil)
        engine = motor
        return motor
    }

    @objc private func onActive(_ notification: Notification) {
        restart()
    }

    private func restart() {
        player = nil
        if UIApplication.shared.applicationState == .active { try? engine?.start() }
    }

    private func play(_ call: CAPPluginCall, _ steps: [HapticPlan.Step], edge: Bool) {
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
            let usage = HapticPlan.usage(call.getString("usage"))
            call.resolve(["path": on > 0 ? "WAVEFORM" : "NONE", "api": self.api,
                          "amplitudeControl": self.supported, "onMs": on, "continuous": !edge && on > 0,
                          "tunable": true, "shaped": true, "usage": usage])
        }
    }
}
