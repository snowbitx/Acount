# Coffer · 本地加密个人信息匣（原 Acount）

> 把账号密码、常用网站、工作待办、碎片备忘和键值配置，全部装进一个加密的本机信息匣。无需注册、无需联网，只记一个主密码。

[![Release](https://img.shields.io/github/v/release/snowbitx/Acount?color=536dfe&label=Download)](https://github.com/snowbitx/Acount/releases/latest)
[![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows-11192d)](https://github.com/snowbitx/Acount/releases/latest)
[![Stars](https://img.shields.io/github/stars/snowbitx/Acount?style=flat&color=536dfe)](https://github.com/snowbitx/Acount/stargazers)

![Coffer 账号列表：分组筛选、明文查看与一键复制](docs/screenshots/01-accounts.png)

## 下载安装

- 前往 [GitHub Releases](https://github.com/snowbitx/Acount/releases/latest) 下载最新版本：
  - macOS：下载 `*-mac-universal.dmg`（同时支持 Apple Silicon 和 Intel）
  - Windows：下载 `*-win-x64-setup.exe`
- 首次打开若提示「来自未认证开发者」，macOS 可在「系统设置 → 隐私与安全性」中允许打开，Windows 点击 SmartScreen 的「仍要运行」。

## 界面预览

*截图均为虚构演示数据。*

| 账号详情一键复制 | 工作待办清单 |
| --- | --- |
| ![账号详情](docs/screenshots/02-detail.png) | ![待办事项](docs/screenshots/03-todos.png) |

| 备忘录（灵感与多行笔记） | 配置项（如「前端源」一键复制） |
| --- | --- |
| ![备忘录](docs/screenshots/04-memos.png) | ![配置项](docs/screenshots/05-configs.png) |

| 深色模式 |
| --- |
| ![深色模式](docs/screenshots/06-dark.png) |

> 为兼容已有保险库与 Touch ID 钥匙串数据，内部数据目录、应用标识与安装路径仍沿用 `Acount`。

## 功能

- 用主密码创建并解锁本地保险库
- 一个账号下可保存多组登录凭据（可选填环境名称、用户名、密码和网站），只记密码也可以；未填写的字段不会显示“默认环境”或空占位
- 账号列表默认显示第 1 组凭据，点击“查看全部”可展开其余凭据，点击卡片空白处弹出详情弹窗
- 支持为账号设置分组：侧边栏点击分组快捷筛选账号（含“未分组”），支持新建、重命名、删除分组
- 列表页支持一键复制用户名、密码和网站；详情弹窗支持快捷复制账号、密码、网站和备注，也可直接在浏览器打开网站
- 独立网站列表支持一键复制链接和在浏览器中打开
- 侧边栏「待办事项」工作清单：支持快速添加、优先级（高/中/低）、截止日期（逾期高亮）、备注、勾选完成、状态筛选（进行中/今天/全部/已完成）、拖拽排序和清理已完成，数据随保险库一起加密存储
- 侧边栏「备忘录」（位于待办事项下方）：支持快速记录、完整标题与多行正文、置顶、关键词搜索、一键复制全文和弹窗编辑（`⌘/Ctrl+S` 保存），随保险库加密存储
- 侧边栏「配置项」：保存前端源、镜像地址、环境参数等非账号键值配置（名称 + 值 + 可选说明），支持置顶、搜索、一键复制值（双击卡片也可复制）和增删改，默认明文不脱敏
- 账号列表上方居中显示搜索框（支持 `⌘/Ctrl+K` 聚焦），卡片每行最多 4 个
- 账号卡片支持删除，并可按住卡片空白区域拖动调整顺序（分组筛选时也可拖动）
- 记录账号名称、环境凭据和备注
- 独立的网站列表，可配置标题、链接和用途，点击链接可在默认浏览器中打开
- 账号密码默认明文显示、不显示小眼睛，编辑和详情中均可直接查看并一键复制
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

### macOS 原生版（Rust 核心 + SwiftUI 界面）

`mac-native/` 下提供体积更小的 macOS 原生客户端（约 5.6 MB），与 Electron 版保险库格式完全兼容。构建说明见 [mac-native/README.md](mac-native/README.md)。

## 打包

```bash
# 在 macOS 上生成通用 DMG（Apple Silicon + Intel）
pnpm dist:mac

# 在 Windows 上生成 x64 安装程序
pnpm dist:win
```

推送到 `v*` 标签时，GitHub Actions 会在 macOS 与 Windows runner 上分别构建，并创建 GitHub Release：

```bash
git tag v1.0.6
git push origin v1.0.6
```

未配置 Apple Developer ID 或 Windows 代码签名证书时，系统可能提示应用来自未认证开发者；首次打开需在系统设置中允许。仓库中绝不提交个人 `vault.json`。
