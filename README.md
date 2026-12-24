# Acount

一个简单、本地加密的账号密码记录工具，支持 macOS 与 Windows。

## 功能

- 用主密码创建并解锁本地保险库
- 一个账号下可保存多个环境（如开发、测试、生产），每个环境拥有独立的用户名、密码和网站
- 账号列表默认显示第 1 个环境，可在编辑图标左侧展开或收起全部环境；列表支持纵向滚动
- 账号卡片支持删除，并可按住卡片空白区域拖动调整顺序
- 记录账号名称、环境凭据和备注
- 搜索、新增、编辑和删除账号
- 独立的网站列表，可配置标题、链接和用途，点击链接可在默认浏览器中打开
- 密码默认显示，可点击眼睛图标隐藏；支持一键复制
- 复制敏感内容 30 秒后自动清理剪贴板
- 10 分钟无操作或系统锁屏/休眠时自动上锁
- 浅色 / 深色主题切换，并记住选择
- macOS 默认自动引导启用 Touch ID 解锁；锁屏首次打开时自动弹出 Touch ID，主密码始终可用
- 可配置“每次打开需验证”：关闭后使用系统钥匙串/安全存储免密启动，并停用闲置自动锁定
- 导出和恢复加密备份，方便在 Mac 与 Windows 之间迁移

所有数据只保存在本机，不联网、不云同步。保险库文件使用 `scrypt` 派生密钥和 `AES-256-GCM` 加密；主密码不会写入磁盘。macOS 上启用 Touch ID 后，设备解锁密钥由系统 Keychain/`safeStorage` 加密保存，并在每次指纹解锁前要求 Touch ID 验证。**主密码遗失后无法找回。**

## 开发

```bash
pnpm install
pnpm start
pnpm test
```

数据位置：

- macOS：`~/Library/Application Support/Acount/vault.json`
- Windows：`%APPDATA%\Acount\vault.json`

同目录的 `preferences.json` 只保存主题、Touch ID 偏好与（启用时的）加密后的设备解锁凭据。

## 打包

```bash
# 在 macOS 上生成通用 DMG（Apple Silicon + Intel）
pnpm dist:mac

# 在 Windows 上生成 x64 安装程序
pnpm dist:win
```

推送到 `v*` 标签时，GitHub Actions 会在 macOS 与 Windows runner 上分别构建，并创建 GitHub Release：

```bash
git tag v1.0.5
git push origin v1.0.5
```

未配置 Apple Developer ID 或 Windows 代码签名证书时，系统可能提示应用来自未认证开发者；首次打开需在系统设置中允许。仓库中绝不提交个人 `vault.json`。
