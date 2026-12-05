import AppKit
import UniformTypeIdentifiers
import WebKit

@main
@MainActor
enum ChristmasTree {
    static func main() {
        let application = NSApplication.shared
        let delegate = TreeApplicationDelegate()
        application.setActivationPolicy(.regular)
        application.delegate = delegate
        withExtendedLifetime(delegate) { application.run() }
    }
}

@MainActor
private final class TreeApplicationDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private let photoHandler = "christmasPhoto"
    private var server: LocalWebServer?
    private var pageURL: URL?
    private var window: NSWindow?
    private var webView: WKWebView?
    private var sharingPicker: NSSharingServicePicker?

    func applicationDidFinishLaunching(_ notification: Notification) {
        setUpMenu()
        guard let resources = Bundle.main.resourceURL?.appendingPathComponent("WebAssets", isDirectory: true),
              FileManager.default.isReadableFile(atPath: resources.appendingPathComponent("index.html").path) else {
            showError("找不到网页资源。请从完整的应用包重新打开。")
            NSApplication.shared.terminate(nil)
            return
        }
        let server = LocalWebServer(root: resources)
        self.server = server
        server.start { [weak self] result in
            switch result {
            case .success(let url):
                self?.showWindow(url: url)
            case .failure(let error):
                self?.showError("无法启动本机资源服务。", detail: error.localizedDescription)
                NSApplication.shared.terminate(nil)
            }
        }
    }

    private func showWindow(url: URL) {
        pageURL = url
        let configuration = WKWebViewConfiguration()
        configuration.userContentController.add(self, name: photoHandler)
        configuration.mediaTypesRequiringUserActionForPlayback = []
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = self
        view.uiDelegate = self
        webView = view

        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1100, height: 740),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable],
                              backing: .buffered, defer: false)
        window.title = "圣诞树"
        window.contentMinSize = NSSize(width: 560, height: 480)
        window.isReleasedWhenClosed = false
        window.contentView = view
        window.center()
        self.window = window
        window.makeKeyAndOrderFront(nil)
        NSApplication.shared.activate(ignoringOtherApps: true)
        view.load(URLRequest(url: url))
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationWillTerminate(_ notification: Notification) {
        webView?.configuration.userContentController.removeScriptMessageHandler(forName: photoHandler)
    }

    private func setUpMenu() {
        let main = NSMenu()
        let app = NSMenu(title: "圣诞树")
        app.addItem(withTitle: "退出圣诞树", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let applicationItem = NSMenuItem()
        applicationItem.submenu = app
        main.addItem(applicationItem)

        let edit = NSMenu(title: "编辑")
        for (title, action, key) in [
            ("撤销", "undo:", "z"), ("剪切", "cut:", "x"), ("复制", "copy:", "c"),
            ("粘贴", "paste:", "v"), ("全选", "selectAll:", "a")
        ] {
            edit.addItem(withTitle: title, action: NSSelectorFromString(action), keyEquivalent: key)
        }
        let editItem = NSMenuItem()
        editItem.submenu = edit
        main.addItem(editItem)

        let windowMenu = NSMenu(title: "窗口")
        windowMenu.addItem(withTitle: "关闭窗口", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        windowMenu.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        let windowItem = NSMenuItem()
        windowItem.submenu = windowMenu
        main.addItem(windowItem)
        NSApplication.shared.mainMenu = main
        NSApplication.shared.windowsMenu = windowMenu
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url, let pageURL,
              url.scheme == pageURL.scheme, url.host == pageURL.host, url.port == pageURL.port else {
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled {
            showError("无法加载圣诞树。", detail: error.localizedDescription)
        }
    }

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(isLocalMainFrame(frame) && type == .camera ? .prompt : .deny)
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        guard isLocalMainFrame(frame), let window else {
            completionHandler(nil)
            return
        }
        let panel = NSOpenPanel()
        panel.canChooseDirectories = false
        panel.canChooseFiles = true
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.allowedContentTypes = [.image]
        panel.beginSheetModal(for: window) { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let prefix = "data:image/jpeg;base64,"
        guard message.name == photoHandler, isLocalMainFrame(message.frameInfo),
              let payload = message.body as? [String: String], let action = payload["action"],
              let image = payload["data"], image.hasPrefix(prefix), image.utf8.count <= 20_000_000,
              let data = Data(base64Encoded: String(image.dropFirst(prefix.count))),
              data.starts(with: [0xff, 0xd8, 0xff]), let window else { return }

        switch action {
        case "save":
            let panel = NSSavePanel()
            panel.allowedContentTypes = [.jpeg]
            panel.nameFieldStringValue = "圣诞树合照.jpg"
            panel.beginSheetModal(for: window) { [weak self] response in
                guard response == .OK, let target = panel.url else { return }
                do {
                    try data.write(to: target, options: .atomic)
                } catch {
                    self?.showError("无法保存合照。", detail: error.localizedDescription)
                }
            }
        case "share":
            guard let webView, let photo = NSImage(data: data) else { return }
            let picker = NSSharingServicePicker(items: [photo])
            sharingPicker = picker
            picker.show(relativeTo: webView.bounds, of: webView, preferredEdge: .minY)
        default:
            break
        }
    }

    private func isLocalMainFrame(_ frame: WKFrameInfo) -> Bool {
        guard frame.isMainFrame, let pageURL else { return false }
        let origin = frame.securityOrigin
        return origin.`protocol` == pageURL.scheme && origin.host == pageURL.host && origin.port == pageURL.port
    }

    private func showError(_ text: String, detail: String? = nil) {
        let alert = NSAlert()
        alert.messageText = text
        if let detail { alert.informativeText = detail }
        alert.runModal()
    }
}
