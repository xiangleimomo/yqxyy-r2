#if DEBUG && targetEnvironment(simulator)
import AVFoundation
import WebKit

/// Opt-in, fresh guest simulator only. No account, media URLs, playback screenshots or cookies are exported.
@MainActor
enum SimulatorCheck {
    static let enabled = ProcessInfo.processInfo.arguments.contains("-YQXYYCheckLesson")
    static var file: URL { FileManager.default.temporaryDirectory.appendingPathComponent("lesson-check.txt") }

    private static func status(_ value: String) {
        try? value.write(to: file, atomically: true, encoding: .utf8)
    }

    private static func wait(_ predicate: @escaping @MainActor () -> Bool, seconds: Int = 30) async -> Bool {
        for _ in 0..<(seconds * 5) {
            if predicate() { return true }
            try? await Task.sleep(nanoseconds: 200_000_000)
        }
        return false
    }

    static func start(_ browser: WKWebView) {
        status("Waiting for WebKit and public Watch")
        Task {
            for _ in 0..<120 {
                if browser.url.map(Portal.trusted) == true && !browser.isLoading {
                    let clicked = try? await browser.evaluateJavaScript("""
                        (() => {
                            if (window.SFCloud?.user) return false;
                            const button = document.querySelector('video[data-series="three-kingdoms"][data-episode="1"]')
                                ?.closest('.direct-video-panel')?.querySelector('[data-ios-study]');
                            if (!button || button.disabled) return false;
                            button.click();
                            return true;
                        })()
                        """)
                    if clicked as? Bool == true { return }
                }
                try? await Task.sleep(nanoseconds: 500_000_000)
            }
            status("FAIL · guest Watch button unavailable")
        }
    }

    static func verify(_ model: StudyPlayer, browser: WKWebView) {
        status("Received Watch lesson")
        Task {
            guard await wait({ !model.loadingText && model.duration > 0 && model.playing && model.position > 0.2 },
                             seconds: 55) else {
                status("FAIL · playback not ready, duration \(Int(model.duration)), captions \(model.transcript.cues.count)")
                return
            }
            let text = model.transcript
            guard text.cues.count > 1, text.bilingual else { status("FAIL · missing bilingual captions"); return }
            status("Playing, testing sentence navigation")
            model.jump(to: 0)
            guard await wait({ model.active == 0 && model.player.currentTime().seconds > text.cues[0].start + 0.15 &&
                               model.player.currentTime().seconds < text.cues[0].end }) else {
                status("FAIL · first sentence"); return
            }
            model.setRate(1.5)
            model.step(1)
            let cue = text.cues[1]
            guard await wait({ model.active == 1 && model.player.currentTime().seconds > cue.start + 0.1 &&
                               model.player.currentTime().seconds < cue.end }) else {
                status("FAIL · next sentence"); return
            }
            model.toggleLoop()
            guard await wait({ model.loop == 1 && model.position > cue.end - 1 }),
                  await wait({ model.loop == 1 && model.position < cue.start + 1 && model.active == 1 }) else {
                status("FAIL · loop did not return to start"); return
            }
            model.toggleLoop()
            model.pause()
            let position = model.position
            model.close()
            try? await Task.sleep(nanoseconds: 1_000_000_000)
            let result = try? await browser.evaluateJavaScript(
                "Number(localStorage.getItem('ios-watch-v1:guest:three-kingdoms:1')) || 0")
            guard let saved = result as? Double, abs(saved - position) < 0.2 else {
                status("FAIL · resume point"); return
            }
            status("PASS · Watch → AVPlayer, \(Int(model.duration)) s, \(text.cues.count) cues, bilingual, seek, 1.5x, loop, resume")
        }
    }
}
#endif
