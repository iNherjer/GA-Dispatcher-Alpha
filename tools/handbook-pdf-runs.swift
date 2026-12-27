// Liest ein PDF seitenweise als Zeilen aus Textstücken mit Schriftart, Größe und Lage (macOS PDFKit).
// Aufruf durch tools/build-instructor-handbook.mjs: <PDF> <Ziel-JSON>
// Seite = [Zeile], Zeile = {x0, x1, y, runs: [[Text, Schrift, Größe]]}; y wächst nach oben.
import Foundation
import PDFKit

guard CommandLine.arguments.count == 3, let document = PDFDocument(url: URL(fileURLWithPath: CommandLine.arguments[1])) else { exit(2) }
var pages: [[[String: Any]]] = []
for number in 0..<document.pageCount {
    var lines: [[String: Any]] = []
    guard let page = document.page(at: number), let attributed = page.attributedString else { pages.append(lines); continue }
    let text = attributed.string as NSString
    // characterBounds zählt die eingefügten Zeilenumbrüche nicht mit.
    var start = 0, breaks = 0
    while start < text.length {
        let range = text.lineRange(for: NSRange(location: start, length: 0))
        start = NSMaxRange(range)
        var runs: [[Any]] = []
        var x0 = Double.infinity, x1 = -Double.infinity, y = 0.0, height = 0.0
        attributed.enumerateAttribute(.font, in: range) { value, part, _ in
            let font = value as? NSFont
            runs.append([text.substring(with: part), font?.fontName ?? "", Double(((font?.pointSize ?? 0) * 10).rounded()) / 10])
        }
        for index in range.location..<NSMaxRange(range) {
            if text.character(at: index) == 10 { breaks += 1; continue }
            guard let scalar = Unicode.Scalar(text.character(at: index)), !CharacterSet.whitespacesAndNewlines.contains(scalar), scalar.value != 0xFFFC else { continue }
            let box = page.characterBounds(at: index - breaks)
            if box.width <= 0 || box.height <= 0 { continue }
            x0 = min(x0, box.minX); x1 = max(x1, box.maxX)
            if box.height > height { height = box.height; y = box.midY }
        }
        if x1 > x0 { lines.append(["x0": x0.rounded(), "x1": x1.rounded(), "y": y.rounded(), "runs": runs]) }
    }
    pages.append(lines)
}
try JSONSerialization.data(withJSONObject: pages).write(to: URL(fileURLWithPath: CommandLine.arguments[2]))
