import Foundation

enum Portal {
    static let home = URL(string: "https://yqxxyy.netlify.app/")!
    static let mediaHosts: Set<String> = [
        "cdn.littlefox.com", "cdn.littlefox.co.kr",
        "pub-bf9dac62ea094bcdae4eca9e743f9b61.r2.dev"
    ]

    static func secure(_ url: URL) -> Bool {
        url.scheme?.lowercased() == "https" && url.user == nil && url.password == nil
            && (url.port == nil || url.port == 443) && url.host != nil
    }

    static func trusted(_ url: URL) -> Bool {
        secure(url) && url.host?.lowercased() == home.host
    }

    static func asset(_ value: String, captions: Bool) -> URL? {
        guard value.utf8.count <= 4096, let url = URL(string: value),
              secure(url), let host = url.host?.lowercased(),
              url.fragment == nil, !url.pathComponents.contains(".."),
              !url.path.contains("\\"), !url.path.contains("%") else { return nil }
        let suffix = url.pathExtension.lowercased()
        if captions {
            guard trusted(url), url.path.hasPrefix("/data/"), ["vtt", "srt"].contains(suffix) else { return nil }
        } else {
            guard ["m3u8", "mp4"].contains(suffix),
                  (trusted(url) && url.path.hasPrefix("/data/")) || mediaHosts.contains(host) else { return nil }
        }
        return url
    }
}

struct Lesson: Identifiable {
    struct Packet: Decodable {
        let id: String
        let title: String
        let series: String
        let sources: [String]
        let tracks: [String]
        let position: Double
        let offset: Double
    }

    let id: String
    let title: String
    let series: String
    let sources: [URL]
    let tracks: [URL]
    let position: Double
    let offset: Double

    init?(_ json: String) {
        guard json.utf8.count < 32768,
              let p = try? JSONDecoder().decode(Packet.self, from: Data(json.utf8)),
              UUID(uuidString: p.id) != nil, !p.title.isEmpty, p.title.count <= 180, p.series.count <= 140,
              (1...5).contains(p.sources.count), p.tracks.count <= 2,
              (0...86400).contains(p.position), (-30...30).contains(p.offset) else { return nil }
        let urls = p.sources.compactMap { Portal.asset($0, captions: false) }
        guard !urls.isEmpty else { return nil }
        id = p.id
        title = p.title
        series = p.series
        sources = urls
        tracks = p.tracks.compactMap { Portal.asset($0, captions: true) }
        position = p.position
        offset = p.offset
    }
}

struct Cue: Equatable {
    let start: Double
    let end: Double
    let english: String
    let chinese: String
}

struct Transcript {
    let cues: [Cue]
    let bilingual: Bool

    init(_ text: String = "") {
        var parsed: [Cue] = []
        let source = text.replacingOccurrences(of: "\r\n", with: "\n")
            .replacingOccurrences(of: "\r", with: "\n")
            .replacingOccurrences(of: "\n[ \\t]+\n", with: "\n\n", options: .regularExpression)
        for block in source.components(separatedBy: "\n\n") {
            let lines = block.components(separatedBy: "\n").map { $0.trimmingCharacters(in: .whitespaces) }
            guard let i = lines.firstIndex(where: { $0.contains("-->") }),
                  !lines[0].hasPrefix("NOTE"), i <= 1 else { continue }
            let range = lines[i].components(separatedBy: "-->")
            guard range.count == 2, let start = Self.time(range[0]), let end = Self.time(range[1]),
                  end > start, end < 86400 else { continue }
            var en: [String] = [], zh: [String] = []
            for line in lines.dropFirst(i + 1) where !line.isEmpty {
                let clean = line.replacingOccurrences(of: "<[^>]*>", with: "", options: .regularExpression)
                    .replacingOccurrences(of: "&amp;", with: "&").replacingOccurrences(of: "&#39;", with: "'")
                    .replacingOccurrences(of: "&quot;", with: "\"").replacingOccurrences(of: "&nbsp;", with: " ")
                    .trimmingCharacters(in: .whitespaces)
                if clean.isEmpty { continue }
                if clean.range(of: "[㐀-鿿]", options: .regularExpression) != nil {
                    zh.append(clean)
                } else {
                    en.append(clean)
                }
            }
            if !en.isEmpty || !zh.isEmpty {
                parsed.append(Cue(start: start, end: end, english: en.joined(separator: " "), chinese: zh.joined()))
            }
            if parsed.count >= 10000 { break }
        }
        cues = parsed.sorted { $0.start < $1.start }
        bilingual = cues.contains { !$0.chinese.isEmpty }
    }

    private static func time(_ value: String) -> Double? {
        guard let first = value.split(whereSeparator: { $0.isWhitespace }).first else { return nil }
        let parts = first.replacingOccurrences(of: ",", with: ".").components(separatedBy: ":")
        guard (2...3).contains(parts.count),
              let h = Int(parts.count == 3 ? parts[0] : "0"), (0..<24).contains(h),
              let m = Int(parts[parts.count - 2]), (0..<60).contains(m),
              let s = Double(parts[parts.count - 1]), (0..<60).contains(s) else { return nil }
        return Double(h * 3600 + m * 60) + s
    }

    // The published VTT is already on the video timeline, including any opening music.
    func index(at videoTime: Double, offset: Double = 0) -> Int? {
        let t = videoTime - offset
        var low = 0, high = cues.count
        while low < high {
            let mid = (low + high) / 2
            if cues[mid].start <= t { low = mid + 1 } else { high = mid }
        }
        return low > 0 && t < cues[low - 1].end ? low - 1 : nil
    }

    func neighbor(at time: Double, offset: Double, direction: Int) -> Int? {
        guard !cues.isEmpty else { return nil }
        if let i = index(at: time, offset: offset) { return min(cues.count - 1, max(0, i + direction)) }
        let next = cues.firstIndex { $0.start + offset > time } ?? cues.count
        return min(cues.count - 1, max(0, direction < 0 ? next - 1 : next))
    }
}
