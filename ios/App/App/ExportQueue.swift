// Turnos de la hoja de compartir, sin UIKit ni Capacitor para poder probarlos en ReceiptTests.
struct ExportQueue<Item> {
    private var items: [Item] = []

    var first: Item? { items.first }

    // true si no había nada delante: toca presentar ya.
    mutating func add(_ item: Item) -> Bool {
        items.append(item)
        return items.count == 1
    }

    // true si queda otra por presentar. Avanzar sin nada en cola no puede cerrar la app.
    mutating func advance() -> Bool {
        guard !items.isEmpty else { return false }
        items.removeFirst()
        return !items.isEmpty
    }
}

// iOS puede avisar dos veces del cierre de una misma hoja. Con otra exportación en cola, el
// segundo aviso la quitaría sin presentarla y la web se quedaría esperando su respuesta.
final class SingleClose {
    private var closed = false

    func begin() -> Bool {
        guard !closed else { return false }
        closed = true
        return true
    }
}
