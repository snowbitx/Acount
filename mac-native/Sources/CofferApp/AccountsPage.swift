import SwiftUI

struct PageHeader: View {
    let eyebrow: String
    let title: String
    let subtitle: String

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(eyebrow)
                .font(.caption.weight(.bold))
                .foregroundStyle(Color.accentColor)
                .tracking(1.2)
            Text(title)
                .font(.system(size: 28, weight: .bold))
            Text(subtitle)
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
    }
}

struct AccountsPage: View {
    @EnvironmentObject var state: AppState
    @Binding var activeSheet: MainWorkspaceView.ActiveSheet?
    @State private var pendingDeleteAccount: AccountModel?

    var body: some View {
        GeometryReader { geo in
            let netWidth = geo.size.width - 56
            let colCount = netWidth >= 1040 ? 4 : (netWidth >= 780 ? 3 : (netWidth >= 520 ? 2 : 1))
            let columns = Array(repeating: GridItem(.flexible(), spacing: 16), count: colCount)
            VStack(spacing: 0) {
                accountsHeader
                accountsBody(columns: columns)
            }
        }
        .alert("确认删除该账号？", isPresented: Binding(
            get: { pendingDeleteAccount != nil },
            set: { if !$0 { pendingDeleteAccount = nil } }
        ), presenting: pendingDeleteAccount) { account in
            Button("取消", role: .cancel) { pendingDeleteAccount = nil }
            Button("删除", role: .destructive) {
                state.deleteAccount(id: account.id)
                pendingDeleteAccount = nil
            }
        } message: { account in
            Text("将永久删除「\(account.name)」，此操作不可撤销。")
        }
    }

    private var accountsHeader: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                PageHeader(
                    eyebrow: "YOUR ACCOUNTS",
                    title: state.selectedGroup == nil ? (state.searchText.isEmpty ? "我的账号" : "搜索结果") : (state.selectedGroup!.isEmpty ? "未分组" : state.selectedGroup!),
                    subtitle: "共 \(state.filteredAccounts().count) 个账号，全部经过本地加密"
                )
                Spacer()
                Button {
                    activeSheet = .accountEditor(nil)
                } label: {
                    Label("添加账号", systemImage: "plus")
                        .padding(.horizontal, 6)
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
            }
            .padding(.horizontal, 28)
            .padding(.top, 24)

            HStack(spacing: 10) {
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                    TextField("搜索账号名称、分组、用户名或网站…", text: $state.searchText)
                        .comfortablePlainField()
                    if !state.searchText.isEmpty {
                        Button { state.searchText = "" } label: {
                            Image(systemName: "xmark.circle.fill")
                        }
                        .buttonStyle(.plain)
                        .foregroundStyle(.secondary)
                    }
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 10))
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.primary.opacity(0.08)))
                .frame(maxWidth: 460)

                if let group = state.selectedGroup {
                    Button {
                        state.selectedGroup = nil
                    } label: {
                        HStack(spacing: 4) {
                            Text(group.isEmpty ? "未分组" : group)
                            Image(systemName: "xmark").font(.caption2)
                        }
                        .font(.caption)
                        .padding(.horizontal, 9)
                        .padding(.vertical, 5)
                        .background(Color.accentColor.opacity(0.12), in: Capsule())
                    }
                    .buttonStyle(.plain)
                }
                Spacer()
            }
            .padding(.horizontal, 28)
            .padding(.vertical, 14)
        }
    }

    @ViewBuilder
    private func accountsBody(columns: [GridItem]) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            if state.filteredAccounts().isEmpty {
                Spacer()
                VStack(spacing: 10) {
                    Image(systemName: "shield").font(.system(size: 36)).foregroundStyle(Color.accentColor)
                    Text(state.accounts.isEmpty ? "还没有保存任何账号" : "没有找到匹配的账号")
                        .font(.headline)
                    Text("点击右上角「添加账号」，只记密码也可以。")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity)
                Spacer()
            } else {
                ScrollView {
                    LazyVGrid(columns: columns, spacing: 16) {
                        ForEach(state.filteredAccounts()) { account in
                            AccountCardView(
                                account: account,
                                onOpenDetail: { activeSheet = .accountDetail(account.id) },
                                onEdit: { activeSheet = .accountEditor(account) },
                                onDelete: { pendingDeleteAccount = account }
                            )
                        }
                    }
                    .padding(.horizontal, 28)
                    .padding(.bottom, 24)
                }
            }
        }
    }
}

struct AccountCardView: View {
    @EnvironmentObject var state: AppState
    let account: AccountModel
    let onOpenDetail: () -> Void
    let onEdit: () -> Void
    let onDelete: () -> Void

    private var firstEnv: EnvironmentDraft? { account.environments.first }
    private var initial: String { String(account.name.prefix(1)).uppercased() }

    private var doubleClickTarget: (value: String, label: String, hint: String) {
        if let env = firstEnv {
            if !env.password.isEmpty {
                return (env.password, "密码已复制", "点账号/密码可复制")
            }
            if !env.username.isEmpty {
                return (env.username, "账号已复制", "点账号/密码可复制")
            }
            if !env.website.isEmpty {
                return (env.website, "网站已复制", "点账号/密码可复制")
            }
        }
        if !account.notes.isEmpty {
            return (account.notes, "备注已复制", "点击查看详情")
        }
        return ("", "", "单击查看详情")
    }

    var body: some View {
        let target = doubleClickTarget

        ZStack(alignment: .topLeading) {
            Color.clear
                .contentShape(Rectangle())
                .onTapGesture(count: 2) {
                    if !target.value.isEmpty {
                        state.copyText(target.value, label: target.label)
                    }
                }
                .onTapGesture(count: 1) {
                    onOpenDetail()
                }

            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 8) {
                    HStack(spacing: 8) {
                        Text(initial)
                            .font(.system(size: 13, weight: .bold))
                            .foregroundStyle(Color.accentColor)
                            .frame(width: 32, height: 32)
                            .background(Color.accentColor.opacity(0.12), in: RoundedRectangle(cornerRadius: 9))

                        VStack(alignment: .leading, spacing: 2) {
                            Text(account.name)
                                .font(.system(size: 15, weight: .semibold))
                                .lineLimit(1)
                                .truncationMode(.tail)
                            Text(account.group.isEmpty ? "本地账号" : "分组 · \(account.group)")
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                                .lineLimit(1)
                        }
                    }
                    .allowsHitTesting(false)

                    Spacer(minLength: 4)

                    HStack(spacing: 4) {
                        Button(action: onEdit) {
                            Image(systemName: "pencil")
                                .font(.system(size: 12, weight: .medium))
                        }
                        .buttonStyle(CardActionButtonStyle())
                        .help("编辑账号")

                        Button(action: onDelete) {
                            Image(systemName: "trash")
                                .font(.system(size: 12, weight: .medium))
                        }
                        .buttonStyle(CardActionButtonStyle(tint: .red))
                        .help("删除账号")
                    }
                }

                if let env = firstEnv {
                    VStack(spacing: 6) {
                        if !env.website.isEmpty || !env.label.isEmpty {
                            HStack(spacing: 6) {
                                Image(systemName: "globe")
                                    .font(.caption2)
                                    .foregroundStyle(.secondary)
                                if !env.label.isEmpty {
                                    Text(env.label)
                                        .font(.caption2.weight(.semibold))
                                        .foregroundStyle(Color.accentColor)
                                        .lineLimit(1)
                                }
                                if !env.website.isEmpty {
                                    Text(env.website)
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                        .lineLimit(1)
                                        .truncationMode(.middle)
                                }
                                Spacer(minLength: 4)
                                if !env.website.isEmpty {
                                    Button { state.openWebsite(env.website) } label: {
                                        Image(systemName: "arrow.up.right.square")
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                            .frame(width: 22, height: 22)
                                    }
                                    .buttonStyle(.plain)
                                    .help("在浏览器打开网站")
                                }
                            }
                            .frame(minHeight: 24)
                        }

                        if !env.username.isEmpty {
                            Button {
                                state.copyText(env.username, label: "账号已复制")
                            } label: {
                                HStack(spacing: 6) {
                                    Image(systemName: "person")
                                        .font(.caption2)
                                        .foregroundStyle(.secondary)
                                    Text(env.username)
                                        .font(.caption)
                                        .foregroundStyle(.primary)
                                        .lineLimit(1)
                                        .truncationMode(.middle)
                                    Spacer(minLength: 6)
                                    Image(systemName: "doc.on.doc")
                                        .font(.caption2)
                                        .foregroundStyle(Color.accentColor)
                                }
                            }
                            .buttonStyle(CardCopyRowStyle(minHeight: 28, boxed: false))
                            .help("点击复制账号")
                        }

                        if !env.password.isEmpty {
                            Button {
                                state.copyText(env.password, label: "密码已复制")
                            } label: {
                                HStack(spacing: 6) {
                                    Image(systemName: "key")
                                        .font(.caption2)
                                        .foregroundStyle(.secondary)
                                    Text(env.password)
                                        .font(.system(.subheadline, design: .monospaced))
                                        .foregroundStyle(.primary)
                                        .lineLimit(1)
                                        .truncationMode(.middle)
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                    Image(systemName: "doc.on.doc")
                                        .font(.caption2)
                                        .foregroundStyle(Color.accentColor)
                                }
                            }
                            .buttonStyle(CardCopyRowStyle(minHeight: 34, boxed: true))
                            .help("点击复制密码")
                        }

                        if env.password.isEmpty && env.username.isEmpty && env.website.isEmpty {
                            Text("点击查看详情")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                                .lineLimit(1)
                        }
                    }
                    .padding(8)
                    .background(Color.primary.opacity(0.03), in: RoundedRectangle(cornerRadius: 10))
                }

                Spacer(minLength: 10)

                VStack(alignment: .leading, spacing: 6) {
                    Divider().opacity(0.55)

                    HStack(spacing: 6) {
                        if !account.notes.isEmpty {
                            Image(systemName: "note.text")
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                            Text(account.notes)
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                                .lineLimit(1)
                                .truncationMode(.tail)
                        } else if account.environments.count > 1 {
                            Text("共 \(account.environments.count) 组凭据，详情可查看全部")
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                                .lineLimit(1)
                        } else {
                            Text("单击查看详情")
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                        }

                        Spacer(minLength: 8)

                        if !target.value.isEmpty {
                            Text(target.hint)
                                .font(.caption2)
                                .foregroundStyle(Color.accentColor.opacity(0.85))
                                .lineLimit(1)
                        }
                    }
                }
                .allowsHitTesting(false)
            }
            .padding(14)
        }
        .frame(maxWidth: .infinity, minHeight: 236, maxHeight: 236, alignment: .topLeading)
        .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.primary.opacity(0.08)))
        .contentShape(Rectangle())
        .contextMenu {
            Button("查看详情", action: onOpenDetail)
            Button("编辑", action: onEdit)
            if let env = firstEnv {
                if !env.password.isEmpty {
                    Button("复制密码") { state.copyText(env.password, label: "密码已复制") }
                }
                if !env.username.isEmpty {
                    Button("复制账号") { state.copyText(env.username, label: "账号已复制") }
                }
                if !env.website.isEmpty {
                    Button("复制网站") { state.copyText(env.website, label: "网站已复制") }
                    Button("在浏览器打开网站") { state.openWebsite(env.website) }
                }
            }
            Divider()
            Button("删除", role: .destructive, action: onDelete)
        }
    }
}

private struct CardCopyRowStyle: ButtonStyle {
    var minHeight: CGFloat = 28
    var boxed: Bool = false

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .padding(.horizontal, boxed ? 9 : 7)
            .frame(maxWidth: .infinity, minHeight: minHeight, alignment: .leading)
            .background(
                RoundedRectangle(cornerRadius: 7, style: .continuous)
                    .fill(boxed
                          ? Color(nsColor: .windowBackgroundColor).opacity(configuration.isPressed ? 0.7 : 1.0)
                          : Color.accentColor.opacity(configuration.isPressed ? 0.16 : 0.06))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 7, style: .continuous)
                    .stroke(boxed ? Color.primary.opacity(0.07) : Color.clear, lineWidth: 1)
            )
            .contentShape(Rectangle())
    }
}

private struct CardActionButtonStyle: ButtonStyle {
    var tint: Color = .primary

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(tint == .red ? Color.red : Color.secondary)
            .frame(width: 26, height: 26)
            .background(
                tint == .red ? Color.red.opacity(configuration.isPressed ? 0.2 : 0.08)
                             : Color.primary.opacity(configuration.isPressed ? 0.12 : 0.05),
                in: RoundedRectangle(cornerRadius: 6)
            )
            .contentShape(Rectangle())
    }
}



