import AppKit
import SwiftUI

@MainActor
final class AppState: ObservableObject {
    @Published var isUnlocked = false
    @Published var vaultExists = false
    @Published var section: AppSection = .accounts
    @Published var selectedGroup: String? = nil // nil = all, "" = ungrouped

    @Published var accounts: [AccountModel] = []
    @Published var groups: [GroupSummary] = []
    @Published var websites: [WebsiteModel] = []
    @Published var todos: [TodoModel] = []
    @Published var memos: [MemoModel] = []
    @Published var configs: [ConfigModel] = []

    @Published var searchText = ""
    @Published var memoSearch = ""
    @Published var configSearch = ""
    @Published var todoFilter = "active"

    let toastCenter = ToastCenter()
    @Published var errorMessage: String? = nil
    @Published var showErrorAlert = false

    @Published var themeDark: Bool = false {
        didSet {
            UserDefaults.standard.set(themeDark, forKey: "themeDark")
            applyAppearance()
        }
    }

    @Published var autoLockEnabled: Bool = true {
        didSet { UserDefaults.standard.set(autoLockEnabled, forKey: "autoLockEnabled") }
    }

    private var lastActivity: Date = Date()
    private var autoLockTimer: Timer?
    private var clipboardClearTimer: Timer?
    private var clipboardChangeCount: Int = 0
    private var toastTimer: Timer?

    var touchIdAvailable: Bool { TouchIDKeychain.isAvailable() }
    @Published var touchIdEnabled: Bool = false
    @Published var autoUnlockEnabled: Bool = false
    private var touchIdAttemptInProgress = false
    private var shouldAutoPromptTouchId = true
    private var touchIdAutoEnableDone: Bool {
        get { UserDefaults.standard.bool(forKey: "touchIdAutoEnableDone") }
        set { UserDefaults.standard.set(newValue, forKey: "touchIdAutoEnableDone") }
    }

    init() {
        themeDark = UserDefaults.standard.object(forKey: "themeDark") as? Bool ?? false
        autoLockEnabled = UserDefaults.standard.object(forKey: "autoLockEnabled") as? Bool ?? true
        autoUnlockEnabled = UserDefaults.standard.bool(forKey: "autoUnlockEnabled")
        refreshStatus()
        touchIdEnabled = TouchIDKeychain.hasStoredCredential() && touchIdAvailable
        startAutoLockMonitor()
    }

    func applyAppearance() {
        let target = NSAppearance(named: themeDark ? .darkAqua : .aqua)
        if NSApp.appearance?.name != target?.name {
            NSApp.appearance = target
        }
    }

    func refreshStatus() {
        let s = Core.status()
        vaultExists = s.exists
        isUnlocked = s.unlocked
    }

    func notify(_ text: String) {
        toastCenter.toast = text
        toastTimer?.invalidate()
        toastTimer = Timer.scheduledTimer(withTimeInterval: 2.6, repeats: false) { [weak self] _ in
            Task { @MainActor in self?.toastCenter.toast = nil }
        }
    }

    func report(_ error: Error) {
        errorMessage = error.localizedDescription
        showErrorAlert = true
    }

    func touchActivity() {
        lastActivity = Date()
    }

    private func startAutoLockMonitor() {
        NSEvent.addLocalMonitorForEvents(matching: [.keyDown, .leftMouseDown, .scrollWheel]) { [weak self] event in
            Task { @MainActor in self?.touchActivity() }
            return event
        }
        autoLockTimer = Timer.scheduledTimer(withTimeInterval: 30, repeats: true) { [weak self] _ in
            Task { @MainActor [weak self] in
                guard let self, self.isUnlocked, self.autoLockEnabled, !self.autoUnlockEnabled else { return }
                if Date().timeIntervalSince(self.lastActivity) >= 600 {
                    self.lock()
                }
            }
        }
        NotificationCenter.default.addObserver(
            forName: NSWorkspace.screensDidSleepNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor [weak self] in
                guard let self, self.isUnlocked, !self.autoUnlockEnabled else { return }
                self.lock()
            }
        }
    }

    func copyText(_ text: String, label: String = "已复制") {
        let pb = NSPasteboard.general
        pb.clearContents()
        pb.setString(text, forType: .string)
        clipboardChangeCount = pb.changeCount
        notify("\(label)，30 秒后自动清除剪贴板")
        clipboardClearTimer?.invalidate()
        clipboardClearTimer = Timer.scheduledTimer(withTimeInterval: 30, repeats: false) { [weak self] _ in
            Task { @MainActor [weak self] in
                guard let self else { return }
                let current = NSPasteboard.general
                if current.changeCount == self.clipboardChangeCount {
                    current.clearContents()
                }
            }
        }
    }

    // MARK: - Auth

    func createVault(password: String, confirm: String) {
        guard password == confirm else {
            report(CoreError.message("两次输入的主密码不一致。"))
            return
        }
        do {
            try Core.create(password: password)
            vaultExists = true
            isUnlocked = true
            loadAll()
            notify("保险库已创建")
            autoEnableTouchIdIfNeeded()
        } catch {
            report(error)
        }
    }

    func unlock(password: String) {
        do {
            try Core.unlock(password: password)
            isUnlocked = true
            loadAll()
            autoEnableTouchIdIfNeeded()
        } catch {
            report(error)
        }
    }

    private func autoEnableTouchIdIfNeeded() {
        guard touchIdAvailable, !touchIdEnabled, !touchIdAutoEnableDone else { return }
        touchIdAutoEnableDone = true
        enableTouchID(autoTriggered: true)
    }

    func unlockWithTouchID() {
        guard touchIdEnabled, !touchIdAttemptInProgress else { return }
        touchIdAttemptInProgress = true
        Task { @MainActor in
            defer { touchIdAttemptInProgress = false }
            do {
                let key = try await TouchIDKeychain.load(reason: "验证指纹以解锁 Coffer")
                try Core.unlockWithKey(key)
                isUnlocked = true
                loadAll()
            } catch {
                let msg = error.localizedDescription
                // Silent on user cancel or fallback so password field remains ready
                if !msg.contains("取消") && !msg.contains("未通过") {
                    notify(msg)
                }
            }
        }
    }

    func enableTouchID(autoTriggered: Bool = false) {
        guard touchIdAvailable else {
            if !autoTriggered { report(CoreError.message("这台设备不支持 Touch ID。")) }
            return
        }
        guard let key = try? Core.sessionKey() else { return }
        Task { @MainActor in
            do {
                try await TouchIDKeychain.save(sessionKeyBase64: key, reason: "验证指纹以启用 Coffer 指纹解锁")
                self.touchIdEnabled = true
                self.shouldAutoPromptTouchId = true
                self.notify("已启用 Touch ID，下次打开将自动验证指纹")
            } catch {
                if autoTriggered {
                    self.touchIdAutoEnableDone = false
                    self.notify("Touch ID 未开启，可在设置中随时开启")
                } else {
                    self.report(error)
                }
            }
        }
    }

    func disableTouchID() {
        TouchIDKeychain.clear()
        touchIdEnabled = false
        shouldAutoPromptTouchId = false
        touchIdAutoEnableDone = true
        notify("已关闭 Touch ID 解锁")
    }

    /// Called whenever the lock screen becomes visible: automatically show Touch ID prompt once per lock cycle.
    func promptTouchIdOnLockScreenIfNeeded() {
        guard !isUnlocked, touchIdEnabled, shouldAutoPromptTouchId else { return }
        shouldAutoPromptTouchId = false
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.55) { [weak self] in
            guard let self, !self.isUnlocked else { return }
            self.unlockWithTouchID()
        }
    }

    func setAutoUnlock(_ enabled: Bool) {
        if enabled {
            do {
                let key = try Core.sessionKey()
                try AutoUnlockStore.save(key: key)
                autoUnlockEnabled = true
                autoLockEnabled = false
                UserDefaults.standard.set(true, forKey: "autoUnlockEnabled")
                UserDefaults.standard.set(false, forKey: "autoLockEnabled")
                notify("已开启免密自动解锁（数据由钥匙串保护）")
            } catch {
                report(error)
            }
        } else {
            AutoUnlockStore.clear()
            autoUnlockEnabled = false
            UserDefaults.standard.set(false, forKey: "autoUnlockEnabled")
            notify("已恢复每次打开需验证主密码")
        }
    }

    func tryAutoUnlock() -> Bool {
        guard autoUnlockEnabled, vaultExists else { return false }
        guard let key = AutoUnlockStore.load() else { return false }
        do {
            try Core.unlockWithKey(key)
            isUnlocked = true
            loadAll()
            return true
        } catch {
            AutoUnlockStore.clear()
            autoUnlockEnabled = false
            return false
        }
    }

    func lock() {
        Core.lock()
        touchIdAttemptInProgress = false
        shouldAutoPromptTouchId = true
        isUnlocked = false
        accounts = []
        groups = []
        websites = []
        todos = []
        memos = []
        configs = []
        section = .accounts
        selectedGroup = nil
        searchText = ""
        NSPasteboard.general.clearContents()
    }

    // MARK: - Data loading

    func loadAll() {
        do {
            accounts = try Core.listAccounts()
            groups = try Core.listGroups()
            websites = try Core.listWebsites()
            todos = try Core.listTodos()
            memos = try Core.listMemos()
            configs = try Core.listConfigs()
        } catch {
            report(error)
        }
    }

    // MARK: - Accounts & Groups

    func filteredAccounts() -> [AccountModel] {
        let query = searchText.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return accounts.filter { acc in
            if let group = selectedGroup {
                if group.isEmpty {
                    if !acc.group.isEmpty { return false }
                } else if acc.group.lowercased() != group.lowercased() {
                    return false
                }
            }
            guard !query.isEmpty else { return true }
            let envHay = acc.environments.flatMap { [$0.label, $0.username, $0.website] }.joined(separator: "\n")
            let hay = "\(acc.name)\n\(acc.group)\n\(acc.notes)\n\(envHay)".lowercased()
            return hay.contains(query)
        }
    }

    func selectSection(_ newSection: AppSection) {
        if section != newSection {
            section = newSection
            if !searchText.isEmpty { searchText = "" }
        }
        if newSection == .accounts && selectedGroup != nil {
            selectedGroup = nil
        }
    }

    func saveAccount(id: String?, name: String, group: String, notes: String, environments: [EnvironmentDraft]) throws {
        let envPayload: [[String: Any]] = environments.map { env in
            ["id": env.id, "label": env.label, "username": env.username, "password": env.password, "website": env.website]
        }
        let payload: [String: Any] = ["name": name, "group": group, "notes": notes, "environments": envPayload]
        if let id {
            accounts = try Core.updateAccount(id: id, payload: payload)
        } else {
            accounts = try Core.createAccount(payload)
        }
        groups = try Core.listGroups()
        if section == .accounts, let g = selectedGroup, !g.isEmpty {
            if !groups.contains(where: { $0.name.lowercased() == g.lowercased() }) {
                selectedGroup = nil
            }
        }
        notify(id == nil ? "账号已保存" : "账号已更新")
    }

    func deleteAccount(id: String) {
        do {
            accounts = try Core.deleteAccount(id: id)
            groups = try Core.listGroups()
            notify("账号已删除")
        } catch {
            report(error)
        }
    }

    func createGroup(name: String) {
        do {
            groups = try Core.createGroup(name: name)
            notify("已添加分组")
        } catch {
            report(error)
        }
    }

    func renameGroup(_ old: String, to newName: String) {
        do {
            groups = try Core.renameGroup(name: old, next: newName)
            accounts = try Core.listAccounts()
            if selectedGroup?.lowercased() == old.lowercased() {
                selectedGroup = newName
            }
            notify("分组已重命名")
        } catch {
            report(error)
        }
    }

    func deleteGroup(_ name: String) {
        do {
            groups = try Core.deleteGroup(name: name)
            accounts = try Core.listAccounts()
            if selectedGroup?.lowercased() == name.lowercased() {
                selectedGroup = nil
            }
            notify("分组已删除，组内账号已移至未分组")
        } catch {
            report(error)
        }
    }

    func openWebsite(_ urlString: String) {
        let raw = urlString.contains("://") ? urlString : "https://\(urlString)"
        if let url = URL(string: raw) {
            NSWorkspace.shared.open(url)
        }
    }
}

@MainActor
final class ToastCenter: ObservableObject {
    @Published var toast: String?
}

enum AutoUnlockStore {
    private static let service = "com.snowbitx.coffer.autounlock"
    private static let account = "device-session-key"

    static func save(key: String) throws {
        guard let data = key.data(using: .utf8) else { return }
        clear()
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        let status = SecItemAdd(query as CFDictionary, nil)
        guard status == errSecSuccess else { throw CoreError.message("无法保存免解锁凭据") }
    }

    static func load() -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
        ]
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
              let data = item as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func clear() {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(query as CFDictionary)
    }
}
