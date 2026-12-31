import SwiftUI
import UniformTypeIdentifiers

struct GroupDropdown: View {
    @EnvironmentObject var state: AppState
    @Binding var value: String
    @State private var isExpanded = false

    private var allGroups: [String] {
        var names = state.groups.map { $0.name }
        for acc in state.accounts where !acc.group.isEmpty {
            if !names.contains(where: { $0.lowercased() == acc.group.lowercased() }) {
                names.append(acc.group)
            }
        }
        return names.sorted { $0.localizedCompare($1) == .orderedAscending }
    }

    private var filteredGroups: [String] {
        if value.trimmingCharacters(in: .whitespaces).isEmpty { return allGroups }
        return allGroups.filter { $0.lowercased().contains(value.lowercased()) || $0 == value }
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Image(systemName: "folder").foregroundStyle(.secondary)
                TextField("不分组（可输入新分组名）", text: $value)
                    .comfortablePlainField()
                    .onChange(of: value) { isExpanded = true }
                Button {
                    withAnimation(.easeInOut(duration: 0.15)) { isExpanded.toggle() }
                } label: {
                    Image(systemName: isExpanded ? "chevron.up" : "chevron.down")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                .buttonStyle(.plain)
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 8)
            .background(Color(nsColor: .textBackgroundColor), in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(isExpanded ? Color.accentColor : Color.primary.opacity(0.12)))

            if isExpanded {
                VStack(spacing: 2) {
                    ForEach(filteredGroups, id: \.self) { option in
                        Button {
                            value = option
                            isExpanded = false
                        } label: {
                            HStack {
                                Image(systemName: "folder").foregroundStyle(.secondary)
                                Text(option)
                                Spacer()
                                if value == option {
                                    Image(systemName: "checkmark").foregroundStyle(Color.accentColor)
                                }
                            }
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(value == option ? Color.accentColor.opacity(0.1) : Color.clear, in: RoundedRectangle(cornerRadius: 6))
                        }
                        .buttonStyle(.plain)
                    }
                    Button {
                        value = ""
                        isExpanded = false
                    } label: {
                        HStack {
                            Image(systemName: "xmark.circle").foregroundStyle(.secondary)
                            Text("不分组").foregroundStyle(.secondary)
                            Spacer()
                            if value.isEmpty {
                                Image(systemName: "checkmark").foregroundStyle(Color.accentColor)
                            }
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(value.isEmpty ? Color.accentColor.opacity(0.1) : Color.clear, in: RoundedRectangle(cornerRadius: 6))
                    }
                    .buttonStyle(.plain)

                    let trimmed = value.trimmingCharacters(in: .whitespaces)
                    if !trimmed.isEmpty && !allGroups.contains(where: { $0.lowercased() == trimmed.lowercased() }) {
                        Text("保存时将创建新分组「\(trimmed)」")
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                            .padding(8)
                    }
                }
                .padding(6)
                .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 10))
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.primary.opacity(0.1)))
                .shadow(color: .black.opacity(0.12), radius: 10, y: 4)
                .padding(.top, 4)
                .zIndex(10)
            }
        }
        .zIndex(isExpanded ? 20 : 1)
    }
}

struct AccountEditorSheet: View {
    @EnvironmentObject var state: AppState
    @Environment(\.dismiss) private var dismiss
    let account: AccountModel?

    @State private var name = ""
    @State private var group = ""
    @State private var notes = ""
    @State private var environments: [EnvironmentDraft] = []
    @State private var errorText: String? = nil

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("账号详情").font(.caption).foregroundStyle(Color.accentColor)
                    Text(account == nil ? "添加账号" : "编辑账号").font(.title2.weight(.bold))
                }
                Spacer()
                Button { dismiss() } label: { Image(systemName: "xmark.circle.fill").font(.title2) }
                    .buttonStyle(.plain).foregroundStyle(.secondary)
            }
            .padding(22)

            Divider()

            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("账号名称 *").font(.caption.weight(.medium))
                        TextField("例如：GitHub", text: $name).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
                    }

                    VStack(alignment: .leading, spacing: 6) {
                        Text("分组").font(.caption.weight(.medium))
                        GroupDropdown(value: $group)
                    }

                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Text("凭据（可只填密码；环境、账号、网站不填则不显示）")
                                .font(.caption.weight(.medium))
                                .foregroundStyle(.secondary)
                            Spacer()
                            Button {
                                environments.append(EnvironmentDraft())
                            } label: {
                                Label("添加环境", systemImage: "plus")
                            }
                            .buttonStyle(.link)
                            .disabled(environments.count >= 20)
                        }
                        ForEach($environments) { $env in
                            VStack(spacing: 8) {
                                HStack {
                                    TextField("环境名称（可选），如：生产环境", text: $env.label)
                                        .textFieldStyle(ComfortableFieldStyle(minHeight: 38))
                                    Spacer()
                                    Button(role: .destructive) {
                                        environments.removeAll { $0.id == env.id }
                                    } label: {
                                        Image(systemName: "trash")
                                    }
                                    .buttonStyle(.plain)
                                    .foregroundStyle(.red)
                                    .disabled(environments.count <= 1)
                                }
                                HStack(spacing: 8) {
                                    TextField("用户名 / 邮箱（可选）", text: $env.username).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
                                    TextField("密码", text: $env.password).textFieldStyle(ComfortableFieldStyle(minHeight: 38)).font(.system(.body, design: .monospaced))
                                }
                                TextField("网站（可选），如：https://example.com", text: $env.website).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
                            }
                            .padding(12)
                            .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 10))
                        }
                    }

                    VStack(alignment: .leading, spacing: 6) {
                        Text("备注").font(.caption.weight(.medium))
                        TextEditor(text: $notes)
                            .frame(height: 72)
                            .overlay(RoundedRectangle(cornerRadius: 6).stroke(Color.primary.opacity(0.12)))
                    }
                }
                .padding(22)
            }

            Divider()
            HStack {
                if let account {
                    Button("删除", role: .destructive) {
                        state.deleteAccount(id: account.id)
                        dismiss()
                    }
                    .buttonStyle(.plain).foregroundStyle(.red)
                }
                if let errorText {
                    Text(errorText).font(.caption).foregroundStyle(.red)
                }
                Spacer()
                Button("取消") { dismiss() }
                    .buttonStyle(.bordered)
                Button(account == nil ? "保存账号" : "保存修改") {
                    save()
                }
                .buttonStyle(.borderedProminent)
                .keyboardShortcut(.defaultAction)
            }
            .padding(18)
        }
        .frame(width: 620, height: 660)
        .onAppear {
            if let account {
                name = account.name
                group = account.group
                notes = account.notes
                environments = account.environments.map {
                    EnvironmentDraft(id: $0.id, label: $0.label, username: $0.username, password: $0.password, website: $0.website)
                }
            }
            if environments.isEmpty { environments = [EnvironmentDraft()] }
        }
    }

    private func save() {
        do {
            try state.saveAccount(id: account?.id, name: name, group: group, notes: notes, environments: environments)
            dismiss()
        } catch {
            errorText = error.localizedDescription
        }
    }
}

struct AccountDetailSheet: View {
    @EnvironmentObject var state: AppState
    @Environment(\.dismiss) private var dismiss
    let accountId: String
    @State private var showEditor = false

    private var account: AccountModel? {
        state.accounts.first(where: { $0.id == accountId })
    }

    var body: some View {
        VStack(spacing: 0) {
            if let account {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(account.group.isEmpty ? "本地账号" : "分组 · \(account.group)")
                            .font(.caption.weight(.semibold)).foregroundStyle(Color.accentColor)
                        Text(account.name).font(.title2.weight(.bold))
                    }
                    Spacer()
                    Button { dismiss() } label: { Image(systemName: "xmark.circle.fill").font(.title2) }
                        .buttonStyle(.plain).foregroundStyle(.secondary)
                }
                .padding(22)
                Divider()
                ScrollView {
                    VStack(spacing: 14) {
                        ForEach(Array(account.environments.enumerated()), id: \.element.id) { index, env in
                            VStack(alignment: .leading, spacing: 10) {
                                HStack {
                                    Text(env.label.isEmpty ? "凭据 \(index + 1)" : env.label).font(.headline)
                                    Spacer()
                                    Text("\(index + 1)/\(account.environments.count)").font(.caption).foregroundStyle(.secondary)
                                }
                                if !env.username.isEmpty {
                                    CopyFieldRow(label: "账号", value: env.username)
                                }
                                if !env.password.isEmpty {
                                    CopyFieldRow(label: "密码", value: env.password, mono: true)
                                }
                                if !env.website.isEmpty {
                                    HStack(spacing: 10) {
                                        Text("网站").font(.subheadline).foregroundStyle(.secondary).frame(width: 40, alignment: .leading)
                                        Text(env.website).font(.system(.body, design: .monospaced)).lineLimit(1).truncationMode(.middle)
                                        Spacer()
                                        Button { state.openWebsite(env.website) } label: { Image(systemName: "arrow.up.right.square") }
                                            .buttonStyle(.plain).help("在浏览器打开")
                                        Button { state.copyText(env.website, label: "网站已复制") } label: { Image(systemName: "doc.on.doc") }
                                            .buttonStyle(.plain)
                                    }
                                    .padding(.horizontal, 12).padding(.vertical, 8)
                                    .background(Color(nsColor: .windowBackgroundColor), in: RoundedRectangle(cornerRadius: 8))
                                }
                            }
                            .padding(14)
                            .background(Color.primary.opacity(0.03), in: RoundedRectangle(cornerRadius: 12))
                        }
                        if !account.notes.isEmpty {
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Text("备注").font(.subheadline.weight(.semibold))
                                    Spacer()
                                    Button { state.copyText(account.notes, label: "备注已复制") } label: { Image(systemName: "doc.on.doc") }
                                        .buttonStyle(.plain)
                                }
                                Text(account.notes).font(.subheadline).foregroundStyle(.secondary).frame(maxWidth: .infinity, alignment: .leading)
                            }
                            .padding(14)
                            .background(Color.primary.opacity(0.03), in: RoundedRectangle(cornerRadius: 12))
                        }
                    }
                    .padding(22)
                }
                Divider()
                HStack {
                    Button("删除", role: .destructive) {
                        state.deleteAccount(id: account.id)
                        dismiss()
                    }
                    .buttonStyle(.plain).foregroundStyle(.red)
                    Spacer()
                    Button("关闭") { dismiss() }.buttonStyle(.bordered)
                    Button { showEditor = true } label: {
                        Label("编辑账号", systemImage: "pencil")
                    }
                    .buttonStyle(.borderedProminent)
                }
                .padding(18)
            } else {
                Text("账号不存在").padding(40)
            }
        }
        .frame(width: 620, height: 640)
        .sheet(isPresented: $showEditor) {
            AccountEditorSheet(account: account)
                .environmentObject(state)
        }
    }
}

struct CopyFieldRow: View {
    @EnvironmentObject var state: AppState
    let label: String
    let value: String
    var mono: Bool = false

    var body: some View {
        HStack(spacing: 10) {
            Text(label).font(.subheadline).foregroundStyle(.secondary).frame(width: 40, alignment: .leading)
            Text(value)
                .font(mono ? .system(.body, design: .monospaced) : .body)
                .lineLimit(1)
                .truncationMode(.middle)
                .textSelection(.enabled)
            Spacer()
            Button { state.copyText(value, label: "\(label)已复制") } label: {
                Label("复制", systemImage: "doc.on.doc")
            }
            .buttonStyle(.bordered)
            .controlSize(.small)
        }
        .padding(.horizontal, 12).padding(.vertical, 8)
        .background(Color(nsColor: .windowBackgroundColor), in: RoundedRectangle(cornerRadius: 8))
    }
}

struct GroupFormSheet: View {
    @EnvironmentObject var state: AppState
    @Environment(\.dismiss) private var dismiss
    let originalName: String?
    let initialValue: String
    @State private var name = ""
    @State private var errorText: String? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(originalName == nil ? "新建分组" : "重命名分组").font(.title3.weight(.bold))
            TextField("分组名称", text: $name).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
            if let errorText { Text(errorText).font(.caption).foregroundStyle(.red) }
            HStack {
                if let originalName {
                    Button("删除分组", role: .destructive) {
                        state.deleteGroup(originalName)
                        dismiss()
                    }
                }
                Spacer()
                Button("取消") { dismiss() }
                Button("保存") {
                    let trimmed = name.trimmingCharacters(in: .whitespaces)
                    guard !trimmed.isEmpty else { errorText = "请填写分组名称。"; return }
                    if let originalName {
                        state.renameGroup(originalName, to: trimmed)
                    } else {
                        state.createGroup(name: trimmed)
                    }
                    dismiss()
                }
                .buttonStyle(.borderedProminent)
                .keyboardShortcut(.defaultAction)
            }
        }
        .padding(22)
        .frame(width: 380)
        .onAppear { name = initialValue }
    }
}

struct WebsiteFormSheet: View {
    @EnvironmentObject var state: AppState
    @Environment(\.dismiss) private var dismiss
    let item: WebsiteModel?
    @State private var title = ""
    @State private var url = ""
    @State private var purpose = ""
    @State private var errorText: String? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(item == nil ? "添加网站" : "编辑网站").font(.title3.weight(.bold))
            TextField("网站标题", text: $title).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
            TextField("网站链接，如 https://example.com", text: $url).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
            TextField("用途说明（可选）", text: $purpose).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
            if let errorText { Text(errorText).font(.caption).foregroundStyle(.red) }
            HStack {
                if let item {
                    Button("删除", role: .destructive) {
                        do { state.websites = try Core.deleteWebsite(id: item.id); dismiss() } catch { errorText = error.localizedDescription }
                    }
                }
                Spacer()
                Button("取消") { dismiss() }
                Button("保存") {
                    do {
                        if let item {
                            state.websites = try Core.updateWebsite(id: item.id, title: title, url: url, purpose: purpose)
                        } else {
                            state.websites = try Core.createWebsite(title: title, url: url, purpose: purpose)
                        }
                        dismiss()
                    } catch { errorText = error.localizedDescription }
                }
                .buttonStyle(.borderedProminent)
            }
        }
        .padding(22)
        .frame(width: 440)
        .onAppear {
            title = item?.title ?? ""
            url = item?.url ?? ""
            purpose = item?.purpose ?? ""
        }
    }
}

struct TodoFormSheet: View {
    @EnvironmentObject var state: AppState
    @Environment(\.dismiss) private var dismiss
    let item: TodoModel?
    @State private var title = ""
    @State private var priority = "medium"
    @State private var dueDate = ""
    @State private var notes = ""
    @State private var errorText: String? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(item == nil ? "新建待办" : "编辑待办").font(.title3.weight(.bold))
            TextField("待办内容", text: $title).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
            HStack {
                Picker("优先级", selection: $priority) {
                    Text("高优先级").tag("high")
                    Text("中优先级").tag("medium")
                    Text("低优先级").tag("low")
                }
                TextField("截止日期 YYYY-MM-DD（可选）", text: $dueDate).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
            }
            TextEditor(text: $notes)
                .comfortableEditorBox(minHeight: 100)
            if let errorText { Text(errorText).font(.caption).foregroundStyle(.red) }
            HStack {
                if let item {
                    Button("删除", role: .destructive) {
                        do { state.todos = try Core.deleteTodo(id: item.id); dismiss() } catch { errorText = error.localizedDescription }
                    }
                }
                Spacer()
                Button("取消") { dismiss() }
                Button("保存") {
                    do {
                        if let item {
                            state.todos = try Core.updateTodo(id: item.id, title: title, priority: priority, dueDate: dueDate, notes: notes)
                        } else {
                            state.todos = try Core.createTodo(title: title, priority: priority, dueDate: dueDate, notes: notes)
                        }
                        dismiss()
                    } catch { errorText = error.localizedDescription }
                }
                .buttonStyle(.borderedProminent)
            }
        }
        .padding(22)
        .frame(width: 460)
        .onAppear {
            title = item?.title ?? ""
            priority = item?.priority ?? "medium"
            dueDate = item?.dueDate ?? ""
            notes = item?.notes ?? ""
        }
    }
}

struct MemoFormSheet: View {
    @EnvironmentObject var state: AppState
    @Environment(\.dismiss) private var dismiss
    let item: MemoModel?
    @State private var title = ""
    @State private var content = ""
    @State private var pinned = false
    @State private var errorText: String? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(item == nil ? "新建备忘录" : "编辑备忘录").font(.title3.weight(.bold))
            TextField("标题（可选）", text: $title).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
            TextEditor(text: $content)
                .comfortableEditorBox(minHeight: 240)
            Toggle("置顶这条备忘录", isOn: $pinned)
            if let errorText { Text(errorText).font(.caption).foregroundStyle(.red) }
            HStack {
                if let item {
                    Button("删除", role: .destructive) {
                        do { state.memos = try Core.deleteMemo(id: item.id); dismiss() } catch { errorText = error.localizedDescription }
                    }
                }
                Spacer()
                Button("取消") { dismiss() }
                Button("保存备忘录") { save() }
                    .buttonStyle(.borderedProminent)
                    .keyboardShortcut("s", modifiers: .command)
            }
        }
        .padding(22)
        .frame(width: 580)
        .onAppear {
            title = item?.title ?? ""
            content = item?.content ?? ""
            pinned = item?.pinned ?? false
        }
    }

    private func save() {
        do {
            if let item {
                state.memos = try Core.updateMemo(id: item.id, title: title, content: content, pinned: pinned)
            } else {
                state.memos = try Core.createMemo(title: title, content: content, pinned: pinned)
            }
            dismiss()
        } catch { errorText = error.localizedDescription }
    }
}

struct ConfigFormSheet: View {
    @EnvironmentObject var state: AppState
    @Environment(\.dismiss) private var dismiss
    let item: ConfigModel?
    @State private var key = ""
    @State private var value = ""
    @State private var note = ""
    @State private var pinned = false
    @State private var errorText: String? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(item == nil ? "新建配置项" : "编辑配置项").font(.title3.weight(.bold))
            TextField("配置名称，例如：前端源", text: $key).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
            TextField("配置值，例如：https://registry.npmmirror.com", text: $value).textFieldStyle(ComfortableFieldStyle(minHeight: 38)).font(.system(.body, design: .monospaced))
            TextField("说明（可选）", text: $note).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
            Toggle("置顶这条配置", isOn: $pinned)
            if let errorText { Text(errorText).font(.caption).foregroundStyle(.red) }
            HStack {
                if let item {
                    Button("删除", role: .destructive) {
                        do { state.configs = try Core.deleteConfig(id: item.id); dismiss() } catch { errorText = error.localizedDescription }
                    }
                }
                Spacer()
                Button("取消") { dismiss() }
                Button("保存配置项") {
                    do {
                        if let item {
                            state.configs = try Core.updateConfig(id: item.id, key: key, value: value, note: note, pinned: pinned)
                        } else {
                            state.configs = try Core.createConfig(key: key, value: value, note: note, pinned: pinned)
                        }
                        dismiss()
                    } catch { errorText = error.localizedDescription }
                }
                .buttonStyle(.borderedProminent)
                .keyboardShortcut("s", modifiers: .command)
            }
        }
        .padding(22)
        .frame(width: 480)
        .onAppear {
            key = item?.key ?? ""
            value = item?.value ?? ""
            note = item?.note ?? ""
            pinned = item?.pinned ?? false
        }
    }
}

struct SettingsSheet: View {
    @EnvironmentObject var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var showChangePassword = false
    @State private var currentPassword = ""
    @State private var nextPassword = ""
    @State private var confirmNext = ""
    @State private var changePasswordError: String? = nil
    @State private var importPassword = ""
    @State private var pendingImportPath: String? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text("设置与备份").font(.title2.weight(.bold))

            GroupBox("安全解锁") {
                VStack(spacing: 12) {
                    Toggle("每次打开需要验证（关闭则钥匙串免密自动解锁）", isOn: Binding(
                        get: { state.autoUnlockEnabled },
                        set: { state.setAutoUnlock(!$0) }
                    ))
                    Toggle("启用闲置自动锁定（10 分钟无操作）", isOn: $state.autoLockEnabled)
                    HStack {
                        Label("Touch ID 指纹解锁", systemImage: "touchid")
                        Spacer()
                        if state.touchIdEnabled {
                            Button("关闭") { state.disableTouchID() }
                        } else {
                            Button("开启") { state.enableTouchID() }
                                .disabled(!state.touchIdAvailable)
                        }
                    }
                }
                .padding(6)
            }

            GroupBox("主密码") {
                DisclosureGroup("修改主密码", isExpanded: $showChangePassword) {
                    VStack(spacing: 8) {
                        SecureField("当前主密码", text: $currentPassword).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
                        SecureField("新主密码（至少 8 位）", text: $nextPassword).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
                        SecureField("再次输入新主密码", text: $confirmNext).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
                        if let changePasswordError { Text(changePasswordError).font(.caption).foregroundStyle(.red) }
                        HStack {
                            Spacer()
                            Button("确认修改") {
                                guard nextPassword == confirmNext else { changePasswordError = "两次输入的新密码不一致。"; return }
                                do {
                                    try Core.changePassword(current: currentPassword, next: nextPassword)
                                    currentPassword = ""; nextPassword = ""; confirmNext = ""
                                    showChangePassword = false
                                    state.notify("主密码已修改")
                                } catch { changePasswordError = error.localizedDescription }
                            }
                            .buttonStyle(.borderedProminent)
                        }
                    }
                    .padding(.top, 8)
                }
                .padding(6)
            }

            GroupBox("加密备份与恢复") {
                VStack(alignment: .leading, spacing: 10) {
                    Text("备份文件与主密码加密，可用于在 Mac 与 Windows 之间迁移。")
                        .font(.caption).foregroundStyle(.secondary)
                    HStack {
                        Button("导出加密备份…") { exportBackup() }
                        Button("从备份恢复…") { chooseBackup() }
                    }
                    if let pendingImportPath {
                        Text("备份文件：\(pendingImportPath)").font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                        HStack {
                            SecureField("输入该备份的主密码", text: $importPassword).textFieldStyle(ComfortableFieldStyle(minHeight: 38))
                            Button("确认恢复") {
                                do {
                                    try Core.importBackup(from: pendingImportPath, password: importPassword)
                                    importPassword = ""
                                    self.pendingImportPath = nil
                                    state.loadAll()
                                    state.notify("备份已恢复")
                                } catch { state.report(error) }
                            }
                            .buttonStyle(.borderedProminent)
                        }
                    }
                }
                .padding(6)
            }

            HStack {
                Spacer()
                Button("完成") { dismiss() }.buttonStyle(.borderedProminent)
            }
        }
        .padding(24)
        .frame(width: 520)
    }

    private func exportBackup() {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = "Coffer-backup-\(Core.today()).acvault"
        panel.begin { response in
            if response == .OK, let url = panel.url {
                do {
                    try Core.exportBackup(to: url.path)
                    state.notify("加密备份已导出")
                } catch {
                    state.report(error)
                }
            }
        }
    }

    private func chooseBackup() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [UTType(filenameExtension: "acvault") ?? .data, .json]
        panel.begin { response in
            if response == .OK, let url = panel.url {
                pendingImportPath = url.path
            }
        }
    }
}
