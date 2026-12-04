import AppKit
import SwiftUI

struct ClockSong: Codable, Identifiable {
    var id: String
    var title: String
    var artist: String
    var lyric: String
    var time: String
    var twiceDaily: Bool
    var videoId: String
    var lyricSeconds: Double
    var youtubeLyricSeconds: Double?
    var enabled: Bool
}
enum ClockStyle: String, Codable, CaseIterable, Identifiable {
    case classic, midnight, heritage, minimal
    var id: String { rawValue }
    var title: String { rawValue.capitalized }
}
struct ClockPreferences: Codable {
    var musicEnabled = true
    var volume = 65.0
    var windowSize = 320.0
    // Optional so existing saved preferences migrate without resetting them.
    var style: ClockStyle? = .classic
    var ticking = true
    var alwaysOnTop = true
    var entries: [ClockSong]
}
@MainActor
final class ClockModel: ObservableObject {
    @Published var settings: ClockPreferences { didSet { saveAndApply() } }
    @Published var ready = false
    @Published var playerReady = false
    @Published var status = "Starting clock…"
    @Published var countdown = false
    var onChange: (() -> Void)?
    var onCommand: (([String: Any]) -> Void)?
    private let key = "MusicClock.preferences.v2"
    private let defaults: [ClockSong]
    init() {
        let data = (try? Data(contentsOf: Bundle.main.url(forResource: "songs", withExtension: "json")!)) ?? Data()
        defaults = (try? JSONDecoder().decode([ClockSong].self, from: data)) ?? []
        if let saved = UserDefaults.standard.data(forKey: key), let value = try? JSONDecoder().decode(ClockPreferences.self, from: saved), Self.valid(value) {
            settings = value
        } else { settings = ClockPreferences(entries: defaults) }
    }
    static func valid(_ value: ClockPreferences) -> Bool {
        value.volume.isFinite && (0...100).contains(value.volume) && value.windowSize.isFinite && (260...800).contains(value.windowSize) && !value.entries.isEmpty && value.entries.count <= 1000 && value.entries.allSatisfy { song in
            song.time.range(of: "^([01][0-9]|2[0-3]):[0-5][0-9]$", options: .regularExpression) != nil && song.videoId.range(of: "^[A-Za-z0-9_-]{11}$", options: .regularExpression) != nil && song.lyricSeconds.isFinite && (0...21600).contains(song.lyricSeconds) && (song.youtubeLyricSeconds.map { $0.isFinite && (0...21600).contains($0) } ?? true)
        }
    }
    private func saveAndApply() {
        guard Self.valid(settings) else { status = "Saved clock preferences could not be applied."; return }
        if let data = try? JSONEncoder().encode(settings) { UserDefaults.standard.set(data, forKey: key) }
        onChange?()
    }
    func snapshot() -> [String: Any]? {
        guard Self.valid(settings), let data = try? JSONEncoder().encode(settings), let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        return json
    }
    func demoSong(_ id: String) {
        onCommand?(["action": "play-video", "entryId": id, "startMode": "default", "countdown": countdown])
    }
    func returnToNow() { onCommand?(["action": "return-now"]) }

}
struct ClockSettingsView: View {
    @ObservedObject var model: ClockModel
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 12) {
                Image(systemName: "clock.fill").font(.system(size: 32)).foregroundStyle(.secondary)
                VStack(alignment: .leading) {
                    Text("Musical Clock").font(.title2.weight(.semibold))
                    Text("Changes appear on your clock immediately.").foregroundStyle(.secondary)
                }
            }.padding(22)
            Form {
                Section("Playback") {
                    Toggle("Enable music", isOn: $model.settings.musicEnabled)
                    HStack { Text("Volume"); Slider(value: $model.settings.volume, in: 0...100, step: 1); Text("\(Int(model.settings.volume))%").monospacedDigit().frame(width: 42) }
                }
                Section("Clock") {
                    Picker("Style", selection: Binding(get: { model.settings.style ?? .classic }, set: { model.settings.style = $0 })) {
                        ForEach(ClockStyle.allCases) { style in Text(style.title).tag(style) }
                    }.pickerStyle(.segmented)
                    Toggle("Always on top", isOn: $model.settings.alwaysOnTop)
                    Toggle("Ticking second hand", isOn: $model.settings.ticking)
                    HStack { Text("Size"); Slider(value: $model.settings.windowSize, in: 260...800, step: 10); Text("\(Int(model.settings.windowSize)) pt").monospacedDigit().frame(width: 60) }
                }
                Section("Songs") {
                    ForEach($model.settings.entries) { $song in
                        HStack(spacing: 12) {
                            Toggle(isOn: $song.enabled) {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(song.title).lineLimit(1)
                                    Text("\(song.artist) · \(song.time)").font(.caption).foregroundStyle(.secondary)
                                }
                            }
                            Button("Demo") { model.demoSong(song.id) }
                                .disabled(!model.playerReady || !model.settings.musicEnabled)
                                .accessibilityLabel("Demo \(song.title)")
                        }.padding(.vertical, 2)
                    }
                    HStack {
                        Toggle("Countdown before demos", isOn: $model.countdown)
                        Spacer()
                        Button("Return to Now") { model.returnToNow() }.disabled(!model.ready)
                    }
                    Text(model.status).font(.caption).foregroundStyle(.secondary).textSelection(.enabled)
                }
            }.formStyle(.grouped)
        }.frame(minWidth: 590, minHeight: 650)
    }
}
