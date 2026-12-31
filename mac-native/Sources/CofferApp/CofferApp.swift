import SwiftUI

@main
struct CofferNativeApp: App {
    @StateObject private var state = AppState()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(state)
                .frame(minWidth: 1000, minHeight: 660)
                .onAppear {
                    if !state.isUnlocked && !state.vaultExists {
                        // Show setup screen directly
                    } else if !state.isUnlocked {
                        _ = state.tryAutoUnlock()
                    }
                }
        }
        .windowStyle(.hiddenTitleBar)
        .windowToolbarStyle(.unified)
        .defaultSize(width: 1240, height: 780)
        .commands {
            CommandMenu("保险库") {
                Button("锁定保险库") { state.lock() }
                    .keyboardShortcut("l", modifiers: .command)
                    .disabled(!state.isUnlocked)
            }
        }
    }
}

struct RootView: View {
    @EnvironmentObject var state: AppState

    var body: some View {
        ZStack {
            if state.isUnlocked {
                MainWorkspaceView()
            } else {
                AuthView()
            }
        }
        .overlay(alignment: .bottom) {
            ToastOverlay(toastCenter: state.toastCenter)
        }
        .onAppear { state.applyAppearance() }
        .onChange(of: state.themeDark) { _ in state.applyAppearance() }
        .onChange(of: state.isUnlocked) { unlocked in
            if !unlocked {
                state.promptTouchIdOnLockScreenIfNeeded()
            }
        }
        .alert("提示", isPresented: $state.showErrorAlert) {
            Button("好", role: .cancel) {}
        } message: {
            Text(state.errorMessage ?? "")
        }
    }
}

struct ToastOverlay: View {
    @ObservedObject var toastCenter: ToastCenter

    var body: some View {
        Group {
            if let toast = toastCenter.toast {
                HStack(spacing: 8) {
                    Image(systemName: "checkmark.circle.fill")
                        .foregroundStyle(.blue)
                    Text(toast)
                        .font(.system(size: 13))
                        .foregroundStyle(.primary)
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
                .background(.regularMaterial, in: Capsule())
                .overlay(Capsule().stroke(Color.primary.opacity(0.08)))
                .shadow(radius: 12)
                .padding(.bottom, 24)
            }
        }
        .animation(.easeInOut(duration: 0.15), value: toastCenter.toast)
    }
}

struct AuthView: View {
    @EnvironmentObject var state: AppState
    @State private var password = ""
    @State private var confirm = ""
    @State private var showSetup = false

    var body: some View {
        HStack(spacing: 0) {
            VStack(alignment: .leading, spacing: 22) {
                HStack(spacing: 12) {
                    ZStack {
                        RoundedRectangle(cornerRadius: 14)
                            .fill(LinearGradient(colors: [.blue, .indigo], startPoint: .topLeading, endPoint: .bottomTrailing))
                            .frame(width: 46, height: 46)
                        Image(systemName: "lock.fill")
                            .font(.title3)
                            .foregroundStyle(.white)
                    }
                    Text("Coffer")
                        .font(.system(size: 32, weight: .bold))
                }
                Spacer().frame(height: 10)
                Text("你的秘密，\n只留在这台电脑。")
                    .font(.system(size: 36, weight: .bold))
                    .lineSpacing(6)
                Text("本地加密个人信息匣。账号、网站、待办、备忘和配置项都加密保存在本机，无需注册、无需联网。")
                    .font(.body)
                    .foregroundStyle(.secondary)
                    .lineSpacing(4)
                    .frame(maxWidth: 380, alignment: .leading)

                VStack(alignment: .leading, spacing: 12) {
                    Label("AES-256-GCM + scrypt 本地加密", systemImage: "shield.checkered")
                    Label("支持 Touch ID 指纹快速解锁", systemImage: "touchid")
                    Label("自动上锁与剪贴板自动清理", systemImage: "timer")
                }
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .padding(.top, 8)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .padding(56)
            .background(Color.accentColor.opacity(0.06))

            VStack(spacing: 20) {
                VStack(alignment: .leading, spacing: 8) {
                    Text(showSetup || !state.vaultExists ? "第一次使用" : "本地保险库")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(Color.accentColor)
                    Text(showSetup || !state.vaultExists ? "创建你的信息匣" : "欢迎回来")
                        .font(.system(size: 26, weight: .bold))
                    Text(showSetup || !state.vaultExists ? "设置一个至少 8 位的主密码，用来加密所有数据。" : "输入主密码解锁 Coffer 信息匣。")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, alignment: .leading)

                VStack(spacing: 12) {
                    SecureField("主密码（至少 8 位）", text: $password)
                        .textFieldStyle(ComfortableFieldStyle(minHeight: 44))
                    if showSetup || !state.vaultExists {
                        SecureField("确认主密码", text: $confirm)
                            .textFieldStyle(ComfortableFieldStyle(minHeight: 44))
                    }
                }
                .padding(.top, 8)

                Button {
                    if showSetup || !state.vaultExists {
                        state.createVault(password: password, confirm: confirm)
                        password = ""
                        confirm = ""
                    } else {
                        state.unlock(password: password)
                        password = ""
                    }
                } label: {
                    Text(showSetup || !state.vaultExists ? "创建本地保险库" : "解锁")
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 6)
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
                .keyboardShortcut(.defaultAction)

                if state.vaultExists && !showSetup && state.touchIdEnabled {
                    Button {
                        state.unlockWithTouchID()
                    } label: {
                        Label("使用 Touch ID 解锁", systemImage: "touchid")
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 4)
                    }
                    .buttonStyle(.bordered)
                    .controlSize(.large)
                }

                if state.vaultExists {
                    Button(showSetup ? "返回解锁" : "从加密备份恢复或新建保险库") {
                        showSetup.toggle()
                        password = ""
                    }
                    .buttonStyle(.link)
                    .font(.caption)
                }

                Spacer()
                Text("主密码遗失后无法找回，请务必牢记。")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            .frame(width: 420, alignment: .topLeading)
            .padding(.top, 120)
            .padding(.horizontal, 44)
        }
        .onAppear {
            state.promptTouchIdOnLockScreenIfNeeded()
        }
    }
}
