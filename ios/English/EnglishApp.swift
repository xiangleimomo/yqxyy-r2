import SwiftUI
import WebKit
import AVFoundation

@main
struct EnglishApp: App {
    var body: some Scene {
        WindowGroup {
            Classroom()
        }
    }
}

private struct Classroom: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> ClassroomController { ClassroomController() }
    func updateUIViewController(_ controller: ClassroomController, context: Context) {}
}

// WKUserContentController retains its handlers. Keep the web view's owner weak.
@MainActor
private final class Messages: NSObject, WKScriptMessageHandler {
    weak var owner: ClassroomController?
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        owner?.receive(message)
    }
}

@MainActor
final class ClassroomController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private var browser: WKWebView!
    private let spinner = UIActivityIndicatorView(style: .large)
    private let retry = UIButton(type: .system)
    private var sessionID: String?
    private var recoveryCount = 0

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.allowsAirPlayForMediaPlayback = true
        config.allowsPictureInPictureMediaPlayback = true
        config.defaultWebpagePreferences.preferredContentMode = .mobile
        config.applicationNameForUserAgent = "YQXYYiOS/1.0.0"
        if let path = Bundle.main.url(forResource: "StudyBridge", withExtension: "js"),
           let script = try? String(contentsOf: path, encoding: .utf8) {
            let messages = Messages()
            messages.owner = self
            config.userContentController.add(messages, name: "study")
            config.userContentController.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentEnd,
                                                                   forMainFrameOnly: true))
        }
        browser = WKWebView(frame: .zero, configuration: config)
        browser.navigationDelegate = self
        browser.uiDelegate = self
        browser.allowsBackForwardNavigationGestures = true
        browser.scrollView.contentInsetAdjustmentBehavior = .never
        browser.scrollView.backgroundColor = .systemBackground
        spinner.color = .systemBlue
        retry.setTitle("暂时无法打开课堂，点此重试", for: .normal)
        retry.setTitleColor(.systemBlue, for: .normal)
        retry.addTarget(self, action: #selector(start), for: .touchUpInside)
        for element in [browser!, spinner, retry] as [UIView] {
            element.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(element)
        }
        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            browser.topAnchor.constraint(equalTo: area.topAnchor),
            browser.bottomAnchor.constraint(equalTo: area.bottomAnchor),
            browser.leadingAnchor.constraint(equalTo: area.leadingAnchor),
            browser.trailingAnchor.constraint(equalTo: area.trailingAnchor),
            spinner.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            spinner.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            retry.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            retry.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            retry.heightAnchor.constraint(greaterThanOrEqualToConstant: 48)
        ])
        start()
    }

    @objc private func start() {
        retry.isHidden = true
        browser.isHidden = false
        spinner.startAnimating()
        var url = Portal.home
        #if DEBUG && targetEnvironment(simulator)
        if SimulatorCheck.enabled {
            url = URL(string: "#/lesson/three-kingdoms/1", relativeTo: Portal.home)!.absoluteURL
            SimulatorCheck.start(browser)
        }
        #endif
        browser.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30))
    }

    private func failed(_ error: Error? = nil) {
        if let error, (error as NSError).code == NSURLErrorCancelled { return }
        browser.isHidden = true
        spinner.stopAnimating()
        retry.isHidden = false
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        spinner.stopAnimating()
        recoveryCount = 0
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { failed(error) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { failed(error) }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        recoveryCount += 1
        if recoveryCount == 1 { start() } else { failed() }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if response.isForMainFrame, let http = response.response as? HTTPURLResponse, http.statusCode >= 400 {
            decisionHandler(.cancel)
            failed()
        } else { decisionHandler(.allow) }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if let frame = action.targetFrame, !frame.isMainFrame {
            // Embedded lessons stay in WebKit. They have no access to native playback messages.
            decisionHandler(["https", "about", "blob", "data"].contains(url.scheme ?? "") ? .allow : .cancel)
            return
        }
        if Portal.trusted(url) && action.targetFrame != nil {
            decisionHandler(.allow)
            return
        }
        decisionHandler(.cancel)
        guard action.sourceFrame.isMainFrame, action.navigationType == .linkActivated, Portal.secure(url) else { return }
        if Portal.trusted(url) { webView.load(action.request) }
        else { UIApplication.shared.open(url) }
    }

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let own = origin.protocol == "https" && origin.host == Portal.home.host && [0, 443].contains(origin.port)
        decisionHandler(own && type == .microphone ? .prompt : .deny)
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        guard canShowDialog(frame) else { completionHandler(); return }
        let alert = UIAlertController(title: "一起学英语", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "好", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        guard canShowDialog(frame) else { completionHandler(false); return }
        let alert = UIAlertController(title: "一起学英语", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "取消", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "确定", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }

    private func canShowDialog(_ frame: WKFrameInfo) -> Bool {
        frame.isMainFrame && frame.request.url.map(Portal.trusted) == true && presentedViewController == nil
    }

    fileprivate func receive(_ message: WKScriptMessage) {
        let frame = message.frameInfo
        guard message.name == "study", message.webView === browser, frame.isMainFrame,
              frame.securityOrigin.protocol == "https", frame.securityOrigin.host == Portal.home.host,
              [0, 443].contains(frame.securityOrigin.port), browser.url.map(Portal.trusted) == true,
              let json = message.body as? String, let lesson = Lesson(json) else { return }
        guard sessionID == nil, presentedViewController == nil, view.window != nil else {
            send(lesson.id, "rejected")
            return
        }
        sessionID = lesson.id
        let model = StudyPlayer(lesson: lesson) { [weak self] position, ended, closing in
            guard let self, self.sessionID == lesson.id else { return }
            self.send(lesson.id, closing ? "closed" : "progress", position: position, ended: ended)
            if closing {
                self.sessionID = nil
                self.dismiss(animated: true)
            }
        }
        let host = UIHostingController(rootView: StudyView(model: model))
        host.modalPresentationStyle = .fullScreen
        send(lesson.id, "opened")
        present(host, animated: true)
        #if DEBUG && targetEnvironment(simulator)
        if SimulatorCheck.enabled { SimulatorCheck.verify(model, browser: browser) }
        #endif
    }

    private func send(_ id: String, _ kind: String, position: Double = 0, ended: Bool = false) {
        guard browser.url.map(Portal.trusted) == true else { return }
        let payload: [String: Any] = ["id": id, "kind": kind, "position": position, "ended": ended]
        browser.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('iosStudyResult', {detail: result}))",
                                    arguments: ["result": payload], in: nil, in: .page, completionHandler: nil)
    }
}
