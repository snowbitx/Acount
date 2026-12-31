import SwiftUI

struct WebsitesPage: View {
    @EnvironmentObject var state: AppState
    @Binding var activeSheet: MainWorkspaceView.ActiveSheet?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                PageHeader(eyebrow: "USEFUL LINKS", title: "网站列表", subtitle: "保存常用网站入口、链接和用途说明")
                Spacer()
                Button { activeSheet = .websiteForm(nil) } label: {
                    Label("添加网站", systemImage: "plus")
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
            }
            .padding(.horizontal, 28)
            .padding(.top, 24)
            .padding(.bottom, 16)

            ScrollView {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 280, maximum: 420), spacing: 14)]) {
                    ForEach(state.websites) { site in
                        VStack(alignment: .leading, spacing: 8) {
                            HStack {
                                Image(systemName: "globe").foregroundStyle(Color.accentColor)
                                Text(site.title).font(.headline)
                                Spacer()
                            }
                            Text(site.url).font(.caption).foregroundStyle(.secondary).lineLimit(1).truncationMode(.middle)
                            if !site.purpose.isEmpty {
                                Text(site.purpose).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                            }
                            HStack {
                                Button("打开") { state.openWebsite(site.url) }.buttonStyle(.link)
                                Spacer()
                                Button { state.copyText(site.url, label: "网站已复制") } label: { Image(systemName: "doc.on.doc") }
                                    .buttonStyle(.borderless).help("复制链接")
                                Button { activeSheet = .websiteForm(site) } label: { Image(systemName: "pencil") }
                                    .buttonStyle(.borderless).help("编辑")
                            }
                        }
                        .padding(16)
                        .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 14))
                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.primary.opacity(0.07)))
                    }
                }
                .padding(.horizontal, 28)
            }
            if state.websites.isEmpty {
                Text("还没有保存网站").foregroundStyle(.secondary).frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
    }
}

struct TodosPage: View {
    @EnvironmentObject var state: AppState
    @Binding var activeSheet: MainWorkspaceView.ActiveSheet?
    @State private var quickTitle = ""
    @State private var quickPriority = "medium"
    @State private var quickDue = ""

    private var today: String { Core.today() }

    private var visibleTodos: [TodoModel] {
        let rank = ["high": 0, "medium": 1, "low": 2]
        return state.todos
            .filter { todo in
                switch state.todoFilter {
                case "active": return !todo.completed
                case "today": return !todo.completed && !todo.dueDate.isEmpty && todo.dueDate <= today
                case "completed": return todo.completed
                default: return true
                }
            }
            .sorted { a, b in
                if a.completed != b.completed { return !a.completed }
                let ra = rank[a.priority] ?? 1
                let rb = rank[b.priority] ?? 1
                return ra < rb
            }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                PageHeader(eyebrow: "WORK CHECKLIST", title: "待办事项", subtitle: "记录每天要做的工作，逐项打勾完成")
                Spacer()
                if state.todos.contains(where: { $0.completed }) {
                    Button("清理已完成") {
                        do { state.todos = try Core.clearCompletedTodos() } catch { state.report(error) }
                    }
                    .buttonStyle(.bordered)
                    .controlSize(.large)
                }
                Button { activeSheet = .todoForm(nil) } label: {
                    Label("新建待办", systemImage: "plus")
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
            }
            .padding(.horizontal, 28)
            .padding(.top, 24)
            .padding(.bottom, 16)

            VStack(spacing: 12) {
                HStack(spacing: 10) {
                    TextField("快速添加一条待办，回车直接保存…", text: $quickTitle)
                        .textFieldStyle(ComfortableFieldStyle(minHeight: 38))
                        .onSubmit { addQuick() }
                    Picker("", selection: $quickPriority) {
                        Text("高优先级").tag("high")
                        Text("中优先级").tag("medium")
                        Text("低优先级").tag("low")
                    }
                    .frame(width: 115, height: 36)
                    Button("添加") { addQuick() }
                        .buttonStyle(.borderedProminent)
                        .controlSize(.large)
                }

                HStack(spacing: 8) {
                    ForEach([("active", "进行中"), ("today", "今天"), ("all", "全部"), ("completed", "已完成")], id: \.0) { key, label in
                        Button {
                            state.todoFilter = key
                        } label: {
                            Text(label)
                                .font(.subheadline.weight(state.todoFilter == key ? .semibold : .regular))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 5)
                                .background(state.todoFilter == key ? Color.accentColor.opacity(0.12) : Color.clear, in: Capsule())
                        }
                        .buttonStyle(.plain)
                    }
                    Spacer()
                    Text("共 \(visibleTodos.count) 项").font(.caption).foregroundStyle(.secondary)
                }
            }
            .padding(16)
            .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 14))
            .padding(.horizontal, 28)
            .padding(.bottom, 14)

            if visibleTodos.isEmpty {
                VStack(spacing: 8) {
                    Image(systemName: "checkmark.square").font(.system(size: 32)).foregroundStyle(Color.accentColor.opacity(0.7))
                    Text(state.todoFilter == "completed" ? "还没有已完成的待办" : "当前没有进行中的待办")
                        .font(.headline)
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity)
                .padding(.top, 60)
            } else {
                ScrollView {
                    LazyVStack(spacing: 8) {
                        ForEach(visibleTodos) { todo in
                            TodoRowView(
                                todo: todo,
                                isOverdue: !todo.completed && !todo.dueDate.isEmpty && todo.dueDate < today,
                                onToggle: {
                                    do { state.todos = try Core.toggleTodo(id: todo.id) } catch { state.report(error) }
                                },
                                onEdit: { activeSheet = .todoForm(todo) },
                                onDelete: {
                                    do { state.todos = try Core.deleteTodo(id: todo.id) } catch { state.report(error) }
                                }
                            )
                        }
                    }
                    .padding(.horizontal, 28)
                    .padding(.bottom, 24)
                }
            }
        }
    }

    private func priorityColor(_ p: String) -> Color {
        switch p {
        case "high": return .red
        case "low": return .blue
        default: return .orange
        }
    }

    private func addQuick() {
        let title = quickTitle.trimmingCharacters(in: .whitespaces)
        guard !title.isEmpty else { return }
        do {
            state.todos = try Core.createTodo(title: title, priority: quickPriority, dueDate: quickDue, notes: "")
            quickTitle = ""
            if state.todoFilter == "completed" { state.todoFilter = "active" }
            state.notify("已添加待办事项")
        } catch {
            state.report(error)
        }
    }
}

struct TodoRowView: View {
    let todo: TodoModel
    let isOverdue: Bool
    let onToggle: () -> Void
    let onEdit: () -> Void
    let onDelete: () -> Void

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Button(action: onToggle) {
                Image(systemName: todo.completed ? "checkmark.circle.fill" : "circle")
                    .font(.title3)
                    .foregroundStyle(todo.completed ? Color.accentColor : Color.secondary)
            }
            .buttonStyle(.plain)

            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 8) {
                    Text(todo.title)
                        .font(.body.weight(.medium))
                        .strikethrough(todo.completed)
                        .foregroundStyle(todo.completed ? .secondary : .primary)
                    Text(todo.priorityLabel)
                        .font(.caption2.weight(.semibold))
                        .padding(.horizontal, 6)
                        .padding(.vertical, 2)
                        .background(badgeColor.opacity(0.12), in: Capsule())
                        .foregroundStyle(badgeColor)
                }
                if !todo.notes.isEmpty {
                    Text(todo.notes).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                }
                if !todo.dueDate.isEmpty {
                    Text("\(isOverdue ? "已逾期 · " : "")截止 \(todo.dueDate)")
                        .font(.caption2)
                        .foregroundStyle(isOverdue ? Color.red : Color.secondary)
                }
            }
            Spacer()
            Button(action: onEdit) { Image(systemName: "pencil") }.buttonStyle(.borderless)
            Button(action: onDelete) { Image(systemName: "trash") }.buttonStyle(.borderless).foregroundStyle(.red)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 12))
        .overlay(
            RoundedRectangle(cornerRadius: 12).stroke(
                todo.priority == "high" && !todo.completed ? Color.red.opacity(0.35) : Color.primary.opacity(0.07)
            )
        )
    }

    private var badgeColor: Color {
        switch todo.priority {
        case "high": return .red
        case "low": return .blue
        default: return .orange
        }
    }
}

struct MemosPage: View {
    @EnvironmentObject var state: AppState
    @Binding var activeSheet: MainWorkspaceView.ActiveSheet?
    @State private var quickInput = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                PageHeader(eyebrow: "MEMO PAD", title: "备忘录", subtitle: "随手记下灵感、链接和工作片段，内容加密保存在本机")
                Spacer()
                Button { activeSheet = .memoForm(nil) } label: {
                    Label("新建备忘录", systemImage: "plus")
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
            }
            .padding(.horizontal, 28)
            .padding(.top, 24)
            .padding(.bottom, 16)

            HStack(spacing: 12) {
                HStack(spacing: 8) {
                    Image(systemName: "plus").foregroundStyle(Color.accentColor)
                    TextField("快速记一条备忘，回车直接保存…", text: $quickInput)
                        .comfortablePlainField()
                        .onSubmit { addQuick() }
                    Button("记下") { addQuick() }.buttonStyle(.borderedProminent)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 10))

                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                    TextField("搜索标题或内容…", text: $state.memoSearch)
                        .comfortablePlainField()
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 10)
                .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 10))
                .frame(maxWidth: 260)
            }
            .padding(.horizontal, 28)
            .padding(.bottom, 16)

            ScrollView {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 280, maximum: 420), spacing: 16)]) {
                    ForEach(filteredMemos) { memo in
                        MemoCard(memo: memo) {
                            do {
                                state.memos = try Core.updateMemo(id: memo.id, title: memo.title, content: memo.content, pinned: !memo.pinned)
                            } catch { state.report(error) }
                        } onOpen: {
                            activeSheet = .memoForm(memo)
                        }
                    }
                }
                .padding(.horizontal, 28)
            }
            if filteredMemos.isEmpty {
                Text(state.memos.isEmpty ? "还没有备忘录，在上方输入回车即可记录" : "没有找到匹配的备忘录")
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity)
            }
            Spacer(minLength: 0)
        }
    }

    private var filteredMemos: [MemoModel] {
        let needle = state.memoSearch.lowercased().trimmingCharacters(in: .whitespaces)
        let sorted = state.memos.sorted { a, b in
            if a.pinned != b.pinned { return a.pinned }
            return a.updatedAt > b.updatedAt
        }
        guard !needle.isEmpty else { return sorted }
        return sorted.filter { $0.title.lowercased().contains(needle) || $0.content.lowercased().contains(needle) }
    }

    private func addQuick() {
        let text = quickInput.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        do {
            state.memos = try Core.createMemo(title: "", content: text, pinned: false)
            quickInput = ""
            state.notify("已记下备忘录")
        } catch { state.report(error) }
    }
}

struct MemoCard: View {
    @EnvironmentObject var state: AppState
    let memo: MemoModel
    let onPin: () -> Void
    let onOpen: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top) {
                Text(memo.displayTitle).font(.headline).lineLimit(2)
                Spacer()
                Button(action: onPin) {
                    Image(systemName: memo.pinned ? "pin.fill" : "pin")
                        .foregroundStyle(memo.pinned ? Color.accentColor : Color.secondary)
                }
                .buttonStyle(.plain)
            }
            Text(memo.content)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .lineLimit(5)
                .frame(maxWidth: .infinity, alignment: .leading)
            Divider()
            HStack {
                Text("更新于 \(formatShortDate(memo.updatedAt))").font(.caption2).foregroundStyle(.secondary)
                Spacer()
                Button { state.copyText(memo.content, label: "备忘录内容已复制") } label: { Image(systemName: "doc.on.doc") }
                    .buttonStyle(.plain)
                Button(action: onOpen) { Image(systemName: "pencil") }
                    .buttonStyle(.plain)
                    .padding(.leading, 6)
                Button {
                    do {
                        state.memos = try Core.deleteMemo(id: memo.id)
                    } catch { state.report(error) }
                } label: { Image(systemName: "trash") }
                    .buttonStyle(.plain)
                    .foregroundStyle(.red)
                    .padding(.leading, 6)
            }
        }
        .padding(16)
        .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(memo.pinned ? Color.accentColor.opacity(0.35) : Color.primary.opacity(0.07)))
        .contentShape(Rectangle())
        .onTapGesture(perform: onOpen)
    }
}

struct ConfigsPage: View {
    @EnvironmentObject var state: AppState
    @Binding var activeSheet: MainWorkspaceView.ActiveSheet?
    @State private var quickKey = ""
    @State private var quickValue = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                PageHeader(eyebrow: "QUICK CONFIGS", title: "配置项", subtitle: "记住前端源、镜像地址、环境参数等非账号键值配置")
                Spacer()
                Button { activeSheet = .configForm(nil) } label: {
                    Label("新建配置项", systemImage: "plus")
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
            }
            .padding(.horizontal, 28)
            .padding(.top, 24)
            .padding(.bottom, 16)

            HStack(spacing: 10) {
                HStack(spacing: 8) {
                    TextField("名称，如：前端源", text: $quickKey)
                        .comfortablePlainField()
                        .frame(width: 135)
                    Text("=").foregroundStyle(.secondary)
                    TextField("配置值，如：https://registry.npmmirror.com", text: $quickValue)
                        .comfortablePlainField()
                        .onSubmit { addQuick() }
                    Button("添加") { addQuick() }.buttonStyle(.borderedProminent)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 10))

                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                    TextField("搜索名称、值或说明…", text: $state.configSearch)
                        .comfortablePlainField()
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 10)
                .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 10))
                .frame(maxWidth: 240)
            }
            .padding(.horizontal, 28)
            .padding(.bottom, 16)

            ScrollView {
                LazyVStack(spacing: 10) {
                    ForEach(filteredConfigs) { config in
                        HStack(spacing: 14) {
                            VStack(alignment: .leading, spacing: 6) {
                                HStack(spacing: 8) {
                                    Text(config.key).font(.headline)
                                    if config.pinned {
                                        Text("置顶").font(.caption2).foregroundStyle(Color.accentColor)
                                            .padding(.horizontal, 6).padding(.vertical, 1)
                                            .background(Color.accentColor.opacity(0.12), in: Capsule())
                                    }
                                }
                                Text(config.value)
                                    .font(.system(.subheadline, design: .monospaced))
                                    .foregroundStyle(.secondary)
                                    .textSelection(.enabled)
                                if !config.note.isEmpty {
                                    Text(config.note).font(.caption).foregroundStyle(.secondary)
                                }
                            }
                            Spacer()
                            Button { state.copyText(config.value, label: "已复制「\(config.key)」的配置值") } label: {
                                Label("复制值", systemImage: "doc.on.doc")
                            }
                            .buttonStyle(.bordered)
                            Button {
                                do {
                                    state.configs = try Core.updateConfig(id: config.id, key: config.key, value: config.value, note: config.note, pinned: !config.pinned)
                                } catch { state.report(error) }
                            } label: {
                                Image(systemName: config.pinned ? "pin.fill" : "pin")
                            }
                            .buttonStyle(.borderless)
                            .foregroundStyle(config.pinned ? Color.accentColor : Color.secondary)
                            Button { activeSheet = .configForm(config) } label: { Image(systemName: "pencil") }
                                .buttonStyle(.borderless)
                            Button {
                                do { state.configs = try Core.deleteConfig(id: config.id) } catch { state.report(error) }
                            } label: { Image(systemName: "trash") }
                                .buttonStyle(.borderless)
                                .foregroundStyle(.red)
                        }
                        .padding(14)
                        .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 13))
                        .overlay(RoundedRectangle(cornerRadius: 13).stroke(config.pinned ? Color.accentColor.opacity(0.3) : Color.primary.opacity(0.07)))
                        .contentShape(Rectangle())
                        .onTapGesture(count: 2) { state.copyText(config.value, label: "已复制「\(config.key)」的配置值") }
                        .onTapGesture { activeSheet = .configForm(config) }
                    }
                }
                .padding(.horizontal, 28)
            }
            if filteredConfigs.isEmpty {
                Text("还没有配置项，例如添加「前端源 = https://registry.npmmirror.com」")
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity)
            }
            Spacer(minLength: 0)
        }
    }

    private var filteredConfigs: [ConfigModel] {
        let needle = state.configSearch.lowercased().trimmingCharacters(in: .whitespaces)
        let sorted = state.configs.sorted { a, b in
            if a.pinned != b.pinned { return a.pinned }
            return a.updatedAt > b.updatedAt
        }
        guard !needle.isEmpty else { return sorted }
        return sorted.filter {
            $0.key.lowercased().contains(needle) || $0.value.lowercased().contains(needle) || $0.note.lowercased().contains(needle)
        }
    }

    private func addQuick() {
        let k = quickKey.trimmingCharacters(in: .whitespaces)
        let v = quickValue.trimmingCharacters(in: .whitespaces)
        guard !k.isEmpty, !v.isEmpty else { return }
        do {
            state.configs = try Core.createConfig(key: k, value: v, note: "", pinned: false)
            quickKey = ""
            quickValue = ""
            state.notify("已添加配置「\(k)」")
        } catch { state.report(error) }
    }
}
