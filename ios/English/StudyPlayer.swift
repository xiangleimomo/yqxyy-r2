import AVFoundation
import SwiftUI

private final class CaptionPolicy: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

    static func load(_ tracks: [URL]) async -> Transcript {
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForResource = 12
        config.httpShouldSetCookies = false
        config.urlCredentialStorage = nil
        let session = URLSession(configuration: config, delegate: CaptionPolicy(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        for url in tracks {
            guard !Task.isCancelled else { break }
            do {
                let (bytes, response) = try await session.bytes(from: url)
                guard let http = response as? HTTPURLResponse, http.statusCode == 200,
                      http.expectedContentLength < 2_000_000 else { continue }
                var data = Data()
                for try await byte in bytes {
                    if data.count >= 2_000_000 { break }
                    data.append(byte)
                }
                guard data.count < 2_000_000, let text = String(data: data, encoding: .utf8) else { continue }
                let transcript = Transcript(text)
                if !transcript.cues.isEmpty { return transcript }
            } catch { continue }
        }
        return Transcript()
    }
}

@MainActor
final class StudyPlayer: ObservableObject {
    let lesson: Lesson
    let player = AVPlayer()
    @Published private(set) var transcript = Transcript()
    @Published private(set) var loadingText = true
    @Published private(set) var active: Int?
    @Published private(set) var loop: Int?
    @Published private(set) var position: Double
    @Published private(set) var duration = 0.0
    @Published private(set) var rate: Float = 1
    @Published private(set) var playing = false
    @Published private(set) var waiting = true
    @Published private(set) var failed = false
    @Published private(set) var offset: Double
    @Published var showChinese = true
    @Published var sliding = false
    private let report: (Double, Bool, Bool) -> Void
    private var sourceIndex = 0
    private var ready = false
    private var ended = false
    private var closed = false
    private var seekID = 0
    private var seeking = false
    private var lastProgress = Date.distantPast
    private var waitingSince = Date()

    init(lesson: Lesson, report: @escaping (Double, Bool, Bool) -> Void) {
        self.lesson = lesson
        self.report = report
        position = lesson.position
        offset = lesson.offset
        player.allowsExternalPlayback = true
    }

    func start() {
        guard player.currentItem == nil, !closed else { return }
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .moviePlayback)
        try? session.setActive(true)
        playing = true
        loadSource(0)
    }

    func loadTranscript() async {
        let result = await CaptionPolicy.load(lesson.tracks)
        guard !Task.isCancelled, !closed else { return }
        transcript = result
        loadingText = false
        updateCaption()
    }

    private func loadSource(_ index: Int) {
        seeking = false
        seekID += 1
        ready = false
        player.pause()
        player.replaceCurrentItem(with: nil)
        sourceIndex = index
        failed = !lesson.sources.indices.contains(index)
        waiting = !failed
        waitingSince = Date()
        if !failed {
            player.replaceCurrentItem(with: AVPlayerItem(url: lesson.sources[index]))
        } else {
            playing = false
        }
    }

    func retry() {
        playing = true
        loadSource(0)
    }

    func itemFailed(_ notification: Notification) {
        guard let item = notification.object as? AVPlayerItem, item === player.currentItem else { return }
        loadSource(sourceIndex + 1)
    }

    func tick() {
        guard !closed, let item = player.currentItem else { return }
        let now = Date()
        if item.status == .failed || (waiting && playing && now.timeIntervalSince(waitingSince) > 20) {
            loadSource(sourceIndex + 1)
            return
        }
        guard item.status == .readyToPlay else { return }
        let length = item.duration.seconds
        if length.isFinite && length > 0 && duration != length { duration = length }
        if !ready {
            ready = true
            seek(duration > 0 && position >= duration - 0.25 ? 0 : position, autoplay: playing)
            return
        }
        guard !sliding, !seeking else { return }
        let stalled = playing && player.timeControlStatus == .waitingToPlayAtSpecifiedRate
        if stalled != waiting {
            waiting = stalled
            if waiting { waitingSince = now }
        }
        let time = player.currentTime().seconds
        guard time.isFinite && time >= 0 else { return }
        if let i = loop, playing, time >= transcript.cues[i].end + offset - 0.025 {
            jump(to: i)
            return
        }
        if abs(position - time) >= 0.025 {
            position = time
            updateCaption()
        }
        if playing && now.timeIntervalSince(lastProgress) >= 5 {
            lastProgress = now
            report(position, ended, false)
        }
    }

    func didEnd(_ note: Notification) {
        guard !closed, let item = note.object as? AVPlayerItem, player.currentItem === item else { return }
        if let loop { jump(to: loop); return }
        playing = false
        ended = true
        waiting = false
        report(position, true, false)
    }

    func pause() {
        playing = false
        player.pause()
        waiting = false
        if !closed { report(position, ended, false) }
    }

    func toggle() {
        if failed { retry(); return }
        if playing { pause(); return }
        if ended { seek(0, autoplay: true); return }
        waitingSince = Date()
        playing = true
        if ready && !seeking { player.rate = rate }
    }

    func setRate(_ value: Float) {
        rate = value
        if playing && ready && !seeking { player.rate = value }
    }

    func setOffset(_ value: Double) {
        offset = max(-30, min(30, value))
        loop = nil
        updateCaption()
    }

    private func updateCaption() {
        let i = transcript.index(at: position, offset: offset)
        if active != i { active = i }
    }

    func scrub(_ value: Double) {
        loop = nil
        seek(value, autoplay: playing)
    }

    func jump(to i: Int) {
        guard transcript.cues.indices.contains(i) else { return }
        if loop != nil { loop = i }
        seek(transcript.cues[i].start + offset, autoplay: true)
    }

    func step(_ direction: Int) {
        if let i = transcript.neighbor(at: position, offset: offset, direction: direction) { jump(to: i) }
    }

    func toggleLoop() {
        if loop != nil { loop = nil; return }
        if let i = active ?? transcript.neighbor(at: position, offset: offset, direction: 1) {
            loop = i
            jump(to: i)
        }
    }

    private func seek(_ value: Double, autoplay: Bool) {
        guard !closed, value.isFinite else { return }
        let time = max(0, min(value, duration > 0 ? max(0, duration - 0.05) : 86400))
        position = time
        ended = false
        playing = autoplay
        updateCaption()
        guard ready else { return }
        player.pause()
        seeking = true
        seekID += 1
        let request = seekID
        waitingSince = Date()
        player.seek(to: CMTime(seconds: time, preferredTimescale: 1000), toleranceBefore: .zero,
                    toleranceAfter: .zero) { [weak self] _ in
            Task { @MainActor in
                guard let self, !self.closed, self.seekID == request else { return }
                self.seeking = false
                if self.playing { self.player.rate = self.rate }
            }
        }
    }

    func close() {
        guard !closed else { return }
        closed = true
        player.pause()
        player.replaceCurrentItem(with: nil)
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        report(position, ended, true)
    }
}
