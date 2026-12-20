import Foundation

func bankReturn(_ url: URL) -> String? {
    guard url.scheme == "micartera", url.host == "bank",
          let parts = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return nil }
    let message = parts.queryItems?.first(where: { $0.name == "msg" })?.value ?? ""
    return message.isEmpty ? "bank|ok" : "bank|error|" + message
}
