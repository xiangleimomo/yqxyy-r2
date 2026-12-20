import Foundation

@main
struct LessonTests {
    static func main() throws {
        let sample = """
        WEBVTT

        1
        00:00:12.125 --> 00:00:13.500 align:center
        <i>Come</i> and
        listen!
        过来听！

        00:13,500 --> 00:15,000
        Next

        00:16,100 --> 00:17,200
        Last

        00:17.123 --> 00:16.100
        invalid
        """
        let t = Transcript(sample.replacingOccurrences(of: "\n", with: "\r\n"))
        precondition(t.cues.count == 3 && t.bilingual)
        precondition(t.cues[0].english == "Come and listen!" && t.cues[0].chinese == "过来听！")
        precondition(t.index(at: 12.124) == nil && t.index(at: 12.125) == 0)
        precondition(t.index(at: 13.5) == 1 && t.index(at: 15) == nil)
        precondition(t.index(at: 13.5, offset: 0.5) == 0)
        precondition(t.index(at: 13, offset: -0.5) == 1)
        precondition(t.neighbor(at: 15.3, offset: 0, direction: 1) == 2)
        precondition(t.neighbor(at: 15.3, offset: 0, direction: -1) == 1)
        precondition(Transcript().neighbor(at: 0, offset: 0, direction: 1) == nil)
        let base = "https://yqxxyy.netlify.app"
        let packet = #"{"id":"11F48F88-5632-4A8D-B404-6A66E04A71B7","title":"One","series":"S","sources":["https://cdn.littlefox.com/a.m3u8?seq=2"],"tracks":["https://yqxxyy.netlify.app/data/s/en.vtt"],"position":4.1,"offset":-0.5}"#
        precondition(Lesson(packet)?.position == 4.1 && Lesson(packet)?.tracks.count == 1)
        precondition(Lesson(packet.replacingOccurrences(of: "cdn.littlefox.com", with: "example.com")) == nil)
        precondition(Lesson(packet.replacingOccurrences(of: "-0.5", with: "-30.1")) == nil)
        for bad in ["http://cdn.littlefox.com/x.mp4", base + ".example.org/x.mp4", "file:///x.mp4",
                    base + ":5555/data/x.mp4", "https://uid@cdn.littlefox.com/y.mp4", base + "/admin/x.mp4",
                    base + "/data/../other.mp4", base + "/data/x.js"] {
            precondition(Portal.asset(bad, captions: false) == nil)
        }
        precondition(Portal.asset("https://cdn.littlefox.com/a.vtt", captions: true) == nil)
        precondition(Portal.asset(base + "/data/subtitles/en-zh.vtt", captions: true) != nil)
        for file in CommandLine.arguments.dropFirst() {
            let contents = try String(contentsOfFile: file, encoding: .utf8)
            let t = Transcript(contents)
            precondition(!t.cues.isEmpty && t.cues.count == contents.components(separatedBy: "-->").count - 1)
            for (i, c) in t.cues.enumerated() {
                precondition(t.index(at: (c.start + c.end) / 2) == i)
                if file.contains("englishChinese") { precondition(!c.chinese.isEmpty && !c.english.isEmpty) }
            }
            print("\(URL(fileURLWithPath: file).lastPathComponent) · \(t.cues.count) cues")
        }
        print("PASS · media URLs, packet validation, VTT, SRT, cue boundaries and offsets")
    }
}
