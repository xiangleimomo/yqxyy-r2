import AVKit
import Combine
import SwiftUI

private let accent = Color(uiColor: .systemBlue)

private final class PlaybackSurface: UIView {
    override class var layerClass: AnyClass { AVPlayerLayer.self }
    var video: AVPlayerLayer { layer as! AVPlayerLayer }
}

private struct Picture: UIViewRepresentable {
    let player: AVPlayer
    func makeUIView(context: Context) -> PlaybackSurface {
        let surface = PlaybackSurface()
        surface.backgroundColor = .black
        surface.video.videoGravity = .resizeAspect
        surface.video.player = player
        return surface
    }
    func updateUIView(_ view: PlaybackSurface, context: Context) {}
}

private struct AirPlay: UIViewRepresentable {
    func makeUIView(context: Context) -> AVRoutePickerView {
        let view = AVRoutePickerView()
        view.prioritizesVideoDevices = true
        view.tintColor = .label
        view.activeTintColor = .systemBlue
        return view
    }
    func updateUIView(_ view: AVRoutePickerView, context: Context) {}
}

private struct Lookup: Identifiable {
    let id: String
}

private struct Definition: UIViewControllerRepresentable {
    let word: String
    func makeUIViewController(context: Context) -> UIReferenceLibraryViewController {
        UIReferenceLibraryViewController(term: word)
    }
    func updateUIViewController(_ controller: UIReferenceLibraryViewController, context: Context) {}
}

private func clock(_ time: Double) -> String {
    let n = Int(min(86400, max(0, time)))
    return String(format: "%02d:%02d", n / 60, n % 60)
}

private struct Sentence: View {
    let cue: Cue
    let translated: Bool
    let active: Bool
    let play: () -> Void

    // Only lexical tokens become tappable. Timestamps and the rest of the row seek.
    private var words: AttributedString {
        var result = AttributedString()
        let text = cue.english
        var from = text.startIndex
        for match in text.matches(of: #/[a-zA-Z]+(?:['’-][a-zA-Z]+)*/#) {
            result.append(AttributedString(String(text[from..<match.range.lowerBound])))
            var word = AttributedString(String(match.output))
            var parts = URLComponents()
            parts.scheme = "studyword"
            parts.host = "define"
            parts.path = "/" + String(match.output)
            word.link = parts.url
            word.foregroundColor = .primary
            result.append(word)
            from = match.range.upperBound
        }
        result.append(AttributedString(String(text[from...])))
        return result
    }

    var body: some View {
        HStack(alignment: .top, spacing: 8) {
            Button(action: play) {
                VStack(spacing: 4) {
                    Image(systemName: active ? "waveform" : "play.fill").font(.caption)
                    Text(clock(cue.start)).monospacedDigit().font(.caption2.weight(.medium))
                }.frame(minWidth: 44, minHeight: 44)
            }
            .accessibilityLabel("从 " + clock(cue.start) + " 播放")
            .foregroundStyle(active ? accent : Color.secondary)
            VStack(alignment: .leading, spacing: 5) {
                if !cue.english.isEmpty {
                    Text(words).font(.body.weight(active ? .semibold : .regular))
                        .lineSpacing(3).tint(.primary)
                }
                if (translated || cue.english.isEmpty) && !cue.chinese.isEmpty {
                    Text(cue.chinese).foregroundStyle(.secondary).font(.subheadline)
                        .onTapGesture(perform: play)
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.vertical, 11).padding(.horizontal, 10)
        .background(active ? accent.opacity(0.12) : Color.clear, in: RoundedRectangle(cornerRadius: 15))
        .overlay(alignment: .leading) {
            if active { Capsule().fill(accent).frame(width: 3, height: 28) }
        }
    }
}

struct StudyView: View {
    @ObservedObject var model: StudyPlayer
    @Environment(\.scenePhase) private var phase
    @State private var word: Lookup?
    @State private var drag = 0.0
    @State private var follow = true
    @State private var expanded = false
    private let timer = Timer.publish(every: 0.10, on: .main, in: .common).autoconnect()

    var body: some View {
        GeometryReader { bounds in
            let wide = bounds.size.width > bounds.size.height * 1.14
            VStack(spacing: 0) {
                if !expanded { heading }
                if expanded {
                    picture
                    controls
                } else if wide {
                    HStack(spacing: 0) {
                        VStack(spacing: 0) { picture; controls }.frame(width: bounds.size.width * 0.55)
                        Divider()
                        transcript
                    }
                } else {
                    picture.frame(height: min(bounds.size.width * 9 / 16, bounds.size.height * 0.37))
                    controls
                    Divider()
                    transcript
                }
            }
            .background(Color(uiColor: .systemBackground))
        }
        .tint(accent)
        .environment(\.openURL, OpenURLAction { url in
            guard url.scheme == "studyword", url.host == "define" else { return .discarded }
            model.pause()
            word = Lookup(id: url.lastPathComponent)
            return .handled
        })
        .sheet(item: $word) { lookup in Definition(word: lookup.id).ignoresSafeArea() }
        .onAppear { model.start() }
        .task { await model.loadTranscript() }
        .onReceive(timer) { _ in model.tick() }
        .onReceive(NotificationCenter.default.publisher(for: .AVPlayerItemDidPlayToEndTime)) { model.didEnd($0) }
        .onReceive(NotificationCenter.default.publisher(for: .AVPlayerItemFailedToPlayToEndTime)) { model.itemFailed($0) }
        .onChange(of: phase) { state in if state == .background { model.pause() } }
    }

    private var heading: some View {
        HStack(spacing: 9) {
            Button(action: model.close) {
                Image(systemName: "chevron.left").font(.headline).frame(width: 44, height: 44)
            }.accessibilityLabel("返回课堂")
            VStack(alignment: .leading, spacing: 2) {
                Text(model.lesson.series).font(.caption.weight(.medium)).foregroundStyle(accent)
                Text(model.lesson.title).font(.headline)
            }.lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
            AirPlay().frame(width: 44, height: 44).accessibilityLabel("隔空播放")
            Menu {
                if model.transcript.bilingual {
                    Toggle("显示中文翻译", isOn: $model.showChinese)
                }
                Section("字幕偏移 " + String(format: "%+.1f 秒", model.offset)) {
                    Button("提前 0.5 秒") { model.setOffset(model.offset - 0.5) }
                    Button("延后 0.5 秒") { model.setOffset(model.offset + 0.5) }
                    Button("重置偏移") { model.setOffset(0) }
                }
                Button("返回课堂", action: model.close)
            } label: {
                Image(systemName: "ellipsis.circle").font(.title3).frame(width: 44, height: 44)
            }.accessibilityLabel("字幕与播放设置")
        }.padding(.horizontal, 6).padding(.vertical, 3)
    }

    private var picture: some View {
        ZStack {
            Color.black
            Picture(player: model.player)
            if model.failed {
                VStack(spacing: 12) {
                    Text("视频暂时无法播放").foregroundStyle(.white)
                    HStack {
                        Button("重新加载", action: model.retry).buttonStyle(.borderedProminent)
                        Button("返回课堂", action: model.close).tint(.white)
                    }
                }
            } else {
                Color.clear.contentShape(Rectangle()).onTapGesture { model.toggle() }
                if model.waiting {
                    ProgressView().tint(.white)
                } else if !model.playing {
                    Image(systemName: "play.circle.fill").font(.system(size: 44))
                        .foregroundStyle(.white).shadow(radius: 5).allowsHitTesting(false)
                }
                if expanded, let i = model.active {
                    let cue = model.transcript.cues[i]
                    VStack(spacing: 4) {
                        if !cue.english.isEmpty { Text(cue.english).font(.title3.weight(.medium)) }
                        if model.showChinese && !cue.chinese.isEmpty { Text(cue.chinese).font(.body) }
                    }
                    .multilineTextAlignment(.center).foregroundStyle(.white)
                    .padding(8).background(.black.opacity(0.72), in: RoundedRectangle(cornerRadius: 9))
                    .padding(12).frame(maxHeight: .infinity, alignment: .bottom)
                    .allowsHitTesting(false)
                }
            }
        }
        .overlay(alignment: .topLeading) {
            if expanded {
                Button(action: model.close) {
                    Image(systemName: "xmark").frame(width: 44, height: 44)
                        .background(.black.opacity(0.4), in: Circle()).foregroundStyle(.white)
                }.padding(8).accessibilityLabel("返回课堂")
            }
        }
        .clipped()
    }

    private var controls: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Text(clock(model.sliding ? drag : model.position))
                Slider(value: Binding(get: { model.sliding ? drag : min(model.position, max(1, model.duration)) },
                                      set: { drag = $0 }), in: 0...max(1, model.duration),
                       onEditingChanged: { sliding in
                    if sliding { drag = model.position } else { model.scrub(drag) }
                    model.sliding = sliding
                })
                .disabled(model.duration <= 0).accessibilityLabel("播放进度")
                Text(clock(model.duration))
            }.monospacedDigit().font(.caption).foregroundStyle(.secondary)
            HStack(spacing: 0) {
                Menu {
                    ForEach([Float(0.5), 0.75, 1, 1.25, 1.5, 2], id: \.self) { rate in
                        Button(String(format: "%g×", rate)) { model.setRate(rate) }
                    }
                } label: {
                    Text(String(format: "%g×", model.rate)).font(.subheadline.bold()).frame(minWidth: 44, minHeight: 44)
                }.accessibilityLabel("播放速度")
                Spacer(minLength: 0)
                skip(-1)
                Spacer(minLength: 0)
                Button(action: model.toggle) {
                    Image(systemName: model.playing ? "pause.fill" : "play.fill")
                        .foregroundStyle(.white).frame(width: 46, height: 46).background(accent, in: Circle())
                }.accessibilityLabel(model.playing ? "暂停" : "播放")
                Spacer(minLength: 0)
                skip(1)
                Spacer(minLength: 0)
                Button(action: model.toggleLoop) {
                    Image(systemName: model.loop == nil ? "repeat.1" : "repeat.1.circle.fill")
                        .font(.title2).frame(width: 44, height: 44)
                }
                .foregroundStyle(model.loop == nil ? Color.primary : accent)
                .disabled(model.transcript.cues.isEmpty)
                .accessibilityLabel(model.loop == nil ? "开始单句循环" : "关闭单句循环")
                Spacer(minLength: 0)
                Button { expanded.toggle() } label: {
                    Image(systemName: expanded ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right")
                        .frame(width: 44, height: 44)
                }.accessibilityLabel(expanded ? "显示文稿" : "全屏播放")
            }.foregroundStyle(.primary)
        }.padding(.horizontal, 14).padding(.bottom, 8)
    }

    private func skip(_ direction: Int) -> some View {
        Button { model.step(direction); follow = true } label: {
            Image(systemName: direction < 0 ? "backward.end.fill" : "forward.end.fill")
                .frame(width: 44, height: 44)
        }
        .disabled(model.transcript.cues.isEmpty)
        .accessibilityLabel(direction < 0 ? "上一句" : "下一句")
    }

    private var transcript: some View {
        ScrollViewReader { proxy in
            VStack(spacing: 0) {
                HStack(spacing: 6) {
                    Text("听力原文").font(.subheadline.bold())
                    if !model.transcript.cues.isEmpty {
                        Text("点词查义").font(.caption).foregroundStyle(.secondary)
                    }
                    Spacer(minLength: 0)
                    if !follow {
                        Button("回到当前句") {
                            follow = true
                            if let i = model.active { proxy.scrollTo(i, anchor: .center) }
                        }.font(.caption.bold()).frame(minHeight: 44)
                    } else if model.transcript.bilingual {
                        Button(model.showChinese ? "双语" : "英文") { model.showChinese.toggle() }
                            .font(.subheadline.weight(.semibold)).frame(minWidth: 44, minHeight: 44)
                    }
                }.padding(.horizontal, 16).frame(minHeight: 44)
                if model.transcript.cues.isEmpty {
                    Text(model.loadingText ? "正在加载字幕…" : "本集暂无可用字幕，可继续观看视频。")
                        .font(.callout).foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    ScrollView {
                        LazyVStack(spacing: 1) {
                            ForEach(model.transcript.cues.indices, id: \.self) { i in
                                Sentence(cue: model.transcript.cues[i], translated: model.showChinese,
                                         active: model.active == i) { model.jump(to: i); follow = true }
                                    .id(i)
                            }
                        }.padding(.horizontal, 8).padding(.bottom, 14)
                    }
                    .simultaneousGesture(DragGesture(minimumDistance: 12).onChanged { _ in
                        if follow { follow = false }
                    })
                    .onAppear { if follow, let i = model.active { proxy.scrollTo(i, anchor: .center) } }
                    .onChange(of: model.active) { i in
                        if follow, let i { withAnimation(.easeOut(duration: 0.2)) { proxy.scrollTo(i, anchor: .center) } }
                    }
                }
            }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        }
    }
}
