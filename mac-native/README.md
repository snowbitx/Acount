# Coffer macOS 原生版（Rust 核心 + SwiftUI 界面）

macOS 客户端采用 **Rust 加密与数据核心 + SwiftUI 原生界面**，替代原来体积庞大的 Electron 运行时；Windows 继续使用根目录的 Electron + NSIS 版本。

## 特点

- **体积**：编译后的 `Coffer.app` 约 **5.6 MB**（Electron 版约 259 MB），DMG 压缩后约 **2.5 MB**。
- **加密格式 100% 兼容**：使用相同的 `scrypt (N=32768, r=8, p=1)` + `AES-256-GCM`（AAD: `acount:vault-format:v1`），直接读写 `~/Library/Application Support/Acount/vault.json`，可直接打开 `.acvault` 加密备份，与 Windows Electron 版互通。
- **原生安全能力**：Touch ID 通过 `LocalAuthentication` + `SecItemAdd` 的 `SecAccessControl` 绑定指纹（`.biometryCurrentSet`）存储在系统钥匙串；「免密自动解锁」使用系统钥匙串存储会话密钥。
- **原生体验**：SwiftUI 原生列表、卡片、弹窗、深浅色模式、系统剪贴板 30 秒自动清除、10 分钟闲置自动锁定、系统锁屏/休眠自动锁定。

## 本地构建

依赖：macOS 14+、Command Line Tools（`swiftc`）以及 Rust stable 工具链（`rustup` 安装）。

```bash
# 构建 .app（默认输出到 ../dist-native/Coffer.app）
mac-native/scripts/build-app.sh 1.0.10

# 或打包成 DMG
hdiutil create -volname Coffer -srcfolder dist-native/Coffer.app -ov -format UDZO dist-native/Coffer-1.0.10-mac-arm64.dmg
```

Rust 核心交叉兼容测试：

```bash
cd mac-native/core && cargo build --release --example cross_check
```

## 目录结构

- `core/src/lib.rs`：Rust 保险库实现（字段校验、CRUD、排序、加解密、备份导入导出、C ABI 导出）
- `Sources/CofferApp/coffer_core.h`：C ABI 头文件，`swiftc` 通过桥接头引用
- `Sources/CofferApp/Bridge.swift`：Swift 对 Rust C ABI 的 JSON 编解码封装
- `Sources/CofferApp/KeychainTouchID.swift` / `AppState.swift`：Touch ID 钥匙串与应用状态管理
- `Sources/CofferApp/*.swift`：SwiftUI 视图与弹窗
