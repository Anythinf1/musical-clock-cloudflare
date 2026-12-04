import AppKit
import SwiftUI
import WebKit

final class ClockPanel: NSPanel {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
}
final class ClockContainer: NSView {
    var clockMenu: NSMenu?
    override func layout() { super.layout(); layer?.cornerRadius = min(bounds.width, bounds.height) / 2 }
    override func mouseDown(with event: NSEvent) { window?.performDrag(with: event) }
    override func hitTest(_ point: NSPoint) -> NSView? {
        if NSApp.currentEvent?.type == .rightMouseDown || NSApp.currentEvent?.type == .leftMouseDown { return self }
        return super.hitTest(point)
    }
    override func rightMouseDown(with event: NSEvent) { if let menu = clockMenu { NSMenu.popUpContextMenu(menu, with: event, for: self) } }
}
@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private var panel: ClockPanel!
    private var web: WKWebView!
    private var status: NSStatusItem!
    private var pinItem: NSMenuItem!
    private var settingsWindow: NSWindow?
    private let model = ClockModel()
    private let appOrigin = "https://dev.ryder.musicclock.desktop"
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .default()
        config.userContentController.add(self, name: "clock")
        if let url = Bundle.main.url(forResource: "clock", withExtension: "css"), let css = try? String(contentsOf: url, encoding: .utf8), let data = try? JSONSerialization.data(withJSONObject: [css]), let literal = String(data: data, encoding: .utf8) {
            let source = "const nativeStyle=document.createElement('style');nativeStyle.textContent=(\(literal))[0];document.documentElement.appendChild(nativeStyle);"
            config.userContentController.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        }
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self; web.uiDelegate = self
        web.underPageBackgroundColor = .clear
        web.allowsBackForwardNavigationGestures = false
        let size = model.settings.windowSize
        panel = ClockPanel(contentRect: NSRect(x: 0, y: 0, width: size, height: size), styleMask: [.borderless, .resizable], backing: .buffered, defer: false)
        panel.title = "Musical Clock"; panel.backgroundColor = .clear; panel.isOpaque = false; panel.hasShadow = true
        panel.isReleasedWhenClosed = false; panel.hidesOnDeactivate = false
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        panel.minSize = NSSize(width: 260, height: 260); panel.maxSize = NSSize(width: 800, height: 800)
        panel.contentAspectRatio = NSSize(width: 1, height: 1)
        let content = ClockContainer(); content.wantsLayer = true; content.layer?.masksToBounds = true
        panel.contentView = content
        web.translatesAutoresizingMaskIntoConstraints = false; content.addSubview(web)
        NSLayoutConstraint.activate([web.leadingAnchor.constraint(equalTo: content.leadingAnchor), web.trailingAnchor.constraint(equalTo: content.trailingAnchor), web.topAnchor.constraint(equalTo: content.topAnchor), web.bottomAnchor.constraint(equalTo: content.bottomAnchor)])
        if !panel.setFrameUsingName("MusicClockDesktop"), let area = NSScreen.main?.visibleFrame { panel.setFrameOrigin(NSPoint(x: area.maxX-size-30, y: area.minY+30)) }
        panel.setFrameAutosaveName("MusicClockDesktop"); panel.delegate = self
        buildMenu()
        model.onChange = { [weak self] in self?.applySettings() }
        model.onCommand = { [weak self] command in self?.send("music-clock-command", command) }
        applySettings(); showClock(); reloadClock()
    }
    private func item(_ title: String, _ action: Selector, key: String = "") -> NSMenuItem {
        let item = NSMenuItem(title: title, action: action, keyEquivalent: key); item.target = self; return item
    }
    private func buildMenu() {
        status = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        status.button?.image = NSImage(systemSymbolName: "clock", accessibilityDescription: "Musical Clock")
        let menu = NSMenu()
        menu.addItem(item("Show Clock", #selector(showClock))); menu.addItem(item("Settings & Demos…", #selector(openSettings), key: ","))
        menu.addItem(item("Hide Clock", #selector(hideClock)))
        pinItem = item("Always on Top", #selector(togglePin)); menu.addItem(pinItem)
        menu.addItem(.separator())
        for (title, size) in [("Small", 300), ("Medium", 420), ("Large", 600)] { let choice = item(title, #selector(resizeClock(_:))); choice.tag = size; menu.addItem(choice) }
        menu.addItem(.separator()); menu.addItem(item("Reload Clock", #selector(reloadClock)))
        menu.addItem(item("Quit Musical Clock", #selector(quitClock), key: "q"))
        status.menu = menu; (panel.contentView as? ClockContainer)?.clockMenu = menu
        let main = NSMenu(); let appItem = NSMenuItem(); let appMenu = NSMenu()
        appMenu.addItem(item("Settings & Demos…", #selector(openSettings), key: ","))
        appMenu.addItem(item("Hide Clock", #selector(hideClock), key: "w")); appMenu.addItem(item("Reload Clock", #selector(reloadClock), key: "r")); appMenu.addItem(item("Quit Musical Clock", #selector(quitClock), key: "q"))
        appItem.submenu = appMenu; main.addItem(appItem)
        let edit = NSMenuItem(); edit.title = "Edit"; let editMenu = NSMenu(title: "Edit")
        for (title, action, key) in [("Undo", "undo:", "z"), ("Cut", "cut:", "x"), ("Copy", "copy:", "c"), ("Paste", "paste:", "v"), ("Select All", "selectAll:", "a")] { editMenu.addItem(NSMenuItem(title: title, action: Selector(action), keyEquivalent: key)) }
        edit.submenu = editMenu; main.addItem(edit); NSApp.mainMenu = main
    }
    private func applySettings() {
        panel.level = model.settings.alwaysOnTop ? .floating : .normal
        pinItem.state = model.settings.alwaysOnTop ? .on : .off
        let size = model.settings.windowSize
        if abs(panel.frame.width-size) > 0.5 { let old = panel.frame; panel.setFrame(NSRect(x: old.midX-size/2, y: old.midY-size/2, width: size, height: size), display: true) }
        if model.ready, let value = model.snapshot() { send("music-clock-settings", value) }
    }
    private func send(_ event: String, _ value: [String: Any]) {
        guard model.ready, let data = try? JSONSerialization.data(withJSONObject: value, options: [.fragmentsAllowed]), let json = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.dispatchEvent(new CustomEvent('\(event)',{detail:\(json)}));", completionHandler: { [weak self] _, error in if error != nil { self?.model.status = "Clock is reloading. Try the demo again in a moment." } })
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.host == "dev.ryder.musicclock.desktop", let value = message.body as? [String: Any] else { return }
        if value["type"] as? String == "ready" { model.ready = true; model.playerReady = value["playerReady"] as? Bool ?? false; model.status = model.playerReady ? "Ready. Choose a demo time." : "Clock ready. Loading YouTube…"; applySettings() }
        if value["type"] as? String == "status", let text = value["message"] as? String { model.status = String(text.prefix(300)) }
    }
    @objc private func showClock() { panel.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) }
    @objc private func hideClock() { panel.orderOut(nil) }
    @objc private func togglePin() { model.settings.alwaysOnTop.toggle() }
    @objc private func resizeClock(_ sender: NSMenuItem) { model.settings.windowSize = Double(sender.tag) }
    @objc private func openSettings() {
        if settingsWindow == nil {
            let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 650, height: 760), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
            window.title = "Musical Clock Settings"; window.isReleasedWhenClosed = false; window.level = .floating
            window.contentView = NSHostingView(rootView: ClockSettingsView(model: model)); window.center(); settingsWindow = window
        }
        settingsWindow?.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
    }
    @objc private func reloadClock() {
        model.ready = false; model.playerReady = false
        guard let url = Bundle.main.url(forResource: "clock", withExtension: "html"), let html = try? String(contentsOf: url, encoding: .utf8) else { model.status = "Clock resources are missing. Reinstall Musical Clock."; return }
        web.loadHTMLString(html, baseURL: URL(string: appOrigin+"/native")!)
    }
    @objc private func quitClock() { NSApp.terminate(nil) }
    func windowDidResize(_ notification: Notification) { if abs(panel.frame.width-model.settings.windowSize)>0.5 { model.settings.windowSize = panel.frame.width }; panel.invalidateShadow() }
    func windowShouldClose(_ sender: NSWindow) -> Bool { hideClock(); return false }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { if (error as NSError).code != NSURLErrorCancelled { model.status = "Clock could not load. Choose Reload Clock from the menu." } }
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard navigationAction.targetFrame?.isMainFrame == true, let url = navigationAction.request.url else { decisionHandler(.allow); return }
        if url.scheme == "about" || url.host == "dev.ryder.musicclock.desktop" { decisionHandler(.allow) }
        else { decisionHandler(.cancel); if ["https", "http"].contains(url.scheme ?? "") { NSWorkspace.shared.open(url) } }
    }
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? { if let url = navigationAction.request.url, ["https", "http"].contains(url.scheme ?? "") { NSWorkspace.shared.open(url) }; return nil }
}
@main struct MusicClockApplication {
    @MainActor static func main() { let application = NSApplication.shared; let delegate = AppDelegate(); application.delegate = delegate; withExtendedLifetime(delegate) { application.run() } }
}
