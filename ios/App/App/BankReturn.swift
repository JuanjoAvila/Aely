import Foundation

func bankReturn(_ url: URL) -> String? {
    guard url.scheme == "micartera", url.host == "bank",
          let parts = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return nil }
    let message = parts.queryItems?.first(where: { $0.name == "msg" })?.value ?? ""
    return message.isEmpty ? "bank|ok" : "bank|error|" + message
}

// Durante el arranque puede llegar también un toque en un aviso. Conservar el último
// destino de cada origen en memoria, sin escribir la confirmación en preferencias.
struct PendingDestinations {
    private var bank: String?
    private var notification: String?

    var isEmpty: Bool { bank == nil && notification == nil }

    mutating func put(_ target: String) {
        guard !target.isEmpty else { return }
        if target.hasPrefix("bank|") {
            // Una segunda apertura del enlace genérico no debe perder un canje pendiente.
            if target == "bank|ok", bank?.hasPrefix("bank|error|confirm:") == true { return }
            bank = target
        } else {
            notification = target
        }
    }

    mutating func take() -> String? {
        if let result = bank {
            bank = nil
            return result
        }
        defer { notification = nil }
        return notification
    }
}
