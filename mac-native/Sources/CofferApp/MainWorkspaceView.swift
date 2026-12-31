import SwiftUI

struct MainWorkspaceView: View {
    @EnvironmentObject var state: AppState
    @State private var activeSheet: ActiveSheet? = nil

    enum ActiveSheet: Identifiable {
        case accountEditor(AccountModel?)
        case accountDetail(String)
        case groupForm(String?, String)
        case settings
        case websiteForm(WebsiteModel?)
        case todoForm(TodoModel?)
        case memoForm(MemoModel?)
        case configForm(ConfigModel?)

        var id: String {
            switch self {
            case .accountEditor(let a): return "editor-\(a?.id ?? "new")"
            case .accountDetail(let id): return "detail-\(id)"
            case .groupForm(let orig, _): return "group-\(orig ?? "new")"
            case .settings: return "settings"
            case .websiteForm(let w): return "web-\(w?.id ?? "new")"
            case .todoForm(let t): return "todo-\(t?.id ?? "new")"
            case .memoForm(let m): return "memo-\(m?.id ?? "new")"
            case .configForm(let c): return "config-\(c?.id ?? "new")"
            }
        }
    }

    var body: some View {
        HStack(spacing: 0) {
            SidebarView(activeSheet: $activeSheet)
            .frame(width: 232)

            Divider()

            WorkspaceHost(state: state, activeSheet: $activeSheet)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .background(Color(nsColor: .windowBackgroundColor))
        }
        .sheet(item: $activeSheet) { sheet in
            switch sheet {
            case .accountEditor(let account):
                AccountEditorSheet(account: account).environmentObject(state)
            case .accountDetail(let id):
                AccountDetailSheet(accountId: id).environmentObject(state)
            case .groupForm(let orig, let initial):
                GroupFormSheet(originalName: orig, initialValue: initial).environmentObject(state)
            case .settings:
                SettingsSheet().environmentObject(state)
            case .websiteForm(let item):
                WebsiteFormSheet(item: item).environmentObject(state)
            case .todoForm(let item):
                TodoFormSheet(item: item).environmentObject(state)
            case .memoForm(let item):
                MemoFormSheet(item: item).environmentObject(state)
            case .configForm(let item):
                ConfigFormSheet(item: item).environmentObject(state)
            }
        }
    }
}

struct SidebarView: View {
    @EnvironmentObject var state: AppState
    @Binding var activeSheet: MainWorkspaceView.ActiveSheet?

    private var ungroupedCount: Int {
        state.accounts.filter { $0.group.isEmpty }.count
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 11) {
                ZStack {
                    RoundedRectangle(cornerRadius: 10)
                        .fill(LinearGradient(colors: [.blue, .indigo], startPoint: .topLeading, endPoint: .bottomTrailing))
                        .frame(width: 34, height: 34)
                    Image(systemName: "lock.fill")
                        .foregroundStyle(.white)
                        .font(.system(size: 15))
                }
                VStack(alignment: .leading, spacing: 1) {
                    Text("Coffer")
                        .font(.system(size: 19, weight: .bold))
                    Text("本地加密信息匣")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
                Spacer()
            }
            .padding(.horizontal, 18)
            .padding(.top, 18)
            .padding(.bottom, 14)

            VStack(spacing: 3) {
                ForEach(AppSection.allCases) { sec in
                    let isSelected: Bool = {
                        if state.section != sec { return false }
                        if sec == .accounts { return state.selectedGroup == nil }
                        return true
                    }()
                    Button {
                        state.selectSection(sec)
                    } label: {
                        HStack(spacing: 9) {
                            Image(systemName: sec.icon)
                                .frame(width: 18)
                            Text(sec.title)
                            Spacer()
                            Text("\(badgeCount(sec))")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(isSelected ? Color.accentColor : .secondary)
                                .padding(.horizontal, 7)
                                .padding(.vertical, 1)
                                .background(Color.accentColor.opacity(isSelected ? 0.14 : 0.07), in: Capsule())
                        }
                        .font(.system(size: 13, weight: .medium))
                        .padding(.horizontal, 11)
                        .padding(.vertical, 8)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(isSelected ? Color.accentColor.opacity(0.12) : Color.clear, in: RoundedRectangle(cornerRadius: 9))
                        .contentShape(Rectangle())
                        .foregroundStyle(isSelected ? Color.accentColor : .primary)
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 12)

            if state.section == .accounts {
                Divider()
                    .padding(.top, 12)
                    .padding(.bottom, 10)
                    .padding(.horizontal, 12)

                HStack {
                    Text("分组")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Spacer()
                    Button {
                        activeSheet = .groupForm(nil, "")
                    } label: {
                        Image(systemName: "plus")
                    }
                    .buttonStyle(.borderless)
                    .help("新建分组")
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 4)

                ScrollView {
                    LazyVStack(spacing: 2) {
                        ForEach(state.groups) { group in
                            GroupNavRow(
                                title: group.name,
                                count: group.count,
                                isSelected: state.selectedGroup?.lowercased() == group.name.lowercased(),
                                icon: "folder"
                            ) {
                                if state.section != .accounts {
                                    state.section = .accounts
                                }
                                state.selectedGroup = state.selectedGroup?.lowercased() == group.name.lowercased() ? nil : group.name
                            }
                            .contextMenu {
                                Button("重命名…") {
                                    activeSheet = .groupForm(group.name, group.name)
                                }
                                Button("删除分组", role: .destructive) {
                                    state.deleteGroup(group.name)
                                }
                            }
                        }
                    }
                    .padding(.horizontal, 12)
                }

                GroupNavRow(
                    title: "未分组",
                    count: ungroupedCount,
                    isSelected: state.selectedGroup == "",
                    icon: "tray"
                ) {
                    if state.section != .accounts { state.section = .accounts }
                    state.selectedGroup = state.selectedGroup == "" ? nil : ""
                }
                .padding(.horizontal, 12)
                .padding(.top, 2)
            } else {
                Spacer()
            }

            Spacer(minLength: 0)

            VStack(spacing: 2) {
                Divider().padding(.bottom, 6)
                HStack {
                    Label("仅存于本机 · 已加密", systemImage: "shield.fill")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    Spacer()
                }
                .padding(.horizontal, 14)
                .padding(.bottom, 6)

                Button {
                    state.themeDark.toggle()
                } label: {
                    Label(state.themeDark ? "浅色模式" : "深色模式", systemImage: state.themeDark ? "sun.max" : "moon")
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.vertical, 6)
                        .padding(.horizontal, 10)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)

                Button {
                    activeSheet = .settings
                } label: {
                    Label("设置与备份", systemImage: "gearshape")
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.vertical, 6)
                        .padding(.horizontal, 10)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)

                Button {
                    state.lock()
                } label: {
                    Label("立即锁定", systemImage: "lock")
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.vertical, 6)
                        .padding(.horizontal, 10)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .keyboardShortcut("l", modifiers: .command)
            }
            .font(.system(size: 13))
            .padding(.horizontal, 12)
            .padding(.bottom, 12)
        }
        .background(Color(nsColor: .windowBackgroundColor).opacity(0.6))
    }

    private func badgeCount(_ sec: AppSection) -> Int {
        switch sec {
        case .accounts: return state.accounts.count
        case .websites: return state.websites.count
        case .todos: return state.todos.filter { !$0.completed }.count
        case .memos: return state.memos.count
        case .configs: return state.configs.count
        }
    }
}

struct GroupNavRow: View {
    let title: String
    let count: Int
    let isSelected: Bool
    let icon: String
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            HStack(spacing: 9) {
                Image(systemName: icon).frame(width: 17)
                Text(title)
                    .lineLimit(1)
                Spacer()
                Text("\(count)")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.secondary)
            }
            .font(.system(size: 12.5))
            .padding(.horizontal, 11)
            .padding(.vertical, 6)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(isSelected ? Color.accentColor.opacity(0.12) : Color.clear, in: RoundedRectangle(cornerRadius: 8))
            .contentShape(Rectangle())
            .foregroundStyle(isSelected ? Color.accentColor : .secondary)
        }
        .buttonStyle(.plain)
    }
}
