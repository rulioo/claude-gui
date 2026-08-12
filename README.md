# Claude GUI

一个基于 **Electron + React + TypeScript** 的图形界面应用，用于封装 **Claude Code CLI**，让应用开发可以完全通过图形界面完成，并支持多项目管理。

![版本](https://img.shields.io/badge/version-0.0.1-blue)

## 功能特性

- 💬 **会话式聊天** — 直接与 Claude 对话，结构化渲染消息（思考过程 / 工具调用 / 工具结果 / 文本卡片）
- 📁 **多项目管理** — 创建、切换、删除多个项目，每个项目独立会话
- 💻 **内置终端** — xterm.js 驱动的集成终端，实时交互
- 📂 **文件浏览器** — 目录树浏览，快速打开文件
- 📝 **代码查看与编辑** — 语法高亮、多标签页、行号、直接编辑保存（Ctrl+S）
- 🖇️ **@-mention 文件选择** — 在输入框输入 `@` 快速引用项目文件
- 🖥️ **悬浮输入框** — 底部悬浮消息输入区
- 🔄 **可拖拽面板** — 项目面板 / 文件面板宽度可自由调整

## 技术栈

| 层面 | 技术 |
|------|------|
| 桌面框架 | Electron 28 |
| 前端框架 | React 18 + TypeScript |
| 构建工具 | Vite 5 |
| 状态管理 | Zustand |
| 终端 | xterm.js（xterm + addon-fit + addon-web-links） |
| 打包 | electron-builder（NSIS） |

## 目录结构

```
claude-gui/
├── src/
│   ├── main/              # Electron 主进程（窗口、IPC、终端、Claude 管理、文件管理）
│   ├── preload/           # 预加载脚本（contextBridge 安全桥接）
│   └── renderer/          # React 渲染进程
│       ├── components/    # 界面组件
│       ├── stores/        # Zustand 状态
│       └── styles/        # 全局样式
├── dist/                  # 构建产物
├── install/               # 打包产物（安装包）
├── launch.js              # 一键启动脚本（自动构建 + 启动）
└── package.json
```

## 环境要求

| 依赖 | 说明 |
|------|------|
| Node.js | ≥ 18 |
| npm | 随 Node.js 安装 |
| Claude Code CLI | `claude` 命令需在 PATH 中（聊天 / Claude 终端功能必需） |

> Claude Code CLI 安装方式：
> ```bash
> npm install -g @anthropic-ai/claude-code
> ```
> 或使用官方安装脚本（见 [Claude Code 文档](https://docs.anthropic.com/en/docs/claude-code)）。

## 快速开始（开发模式）

```bash
# 1. 安装依赖
npm install

# 2. 开发模式（Vite 热更新 + Electron）
npm run dev

# 或使用一键启动脚本（自动编译并启动）
node launch.js
```

## 构建安装包

```bash
# 编译 main / preload / renderer
npm run build

# 标准版：不包含 Claude CLI（输出到 install/ 目录）
npx electron-builder --win nsis

# 完整版：随包附带 Claude Code CLI（输出到 install-cli/ 目录）
npx electron-builder --win nsis --config electron-builder.cli.yml
```

构建产物：

```
install/                      标准版
├── Claude GUI Setup 0.0.1.exe   ← 安装包（新机器可直接安装）
└── win-unpacked/                 ← 免安装绿色版

install-cli/                  完整版（内置 Claude Code CLI，claude.exe 位于
└── Claude GUI Setup 0.0.1.exe   resources/claude-cli/，应用自动优先使用）
```

## 安装与使用

1. 将对应的 `Claude GUI Setup 0.0.1.exe` 拷贝到目标机器
2. 双击运行，按向导选择安装目录，完成后自动创建桌面 / 开始菜单快捷方式
3. 首次运行如出现 **Windows SmartScreen 警告**（应用未签名），点击「更多信息 → 仍要运行」

两种安装包的区别：

| | 标准版 `install/` | 完整版 `install-cli/` |
|---|---|---|
| 内置 Claude Code CLI | ❌ 需另行安装 | ✅ 已内置（含 cli.exe） |
| 聊天功能依赖 | 目标机器需安装 `@anthropic-ai/claude-code` | 开箱即用 |
| 安装包大小 | ~74 MB | ~136 MB |

> **注意（完整版）**：CLI 已随包内置，但首次使用仍需在目标机器上登录授权
> （在终端中运行 `claude` 或通过聊天触发认证流程，输入 API Key 或登录账号）。
> 标准版则需先安装 `@anthropic-ai/claude-code` 并确保 `claude` 命令可用。

## 常用命令

| 命令 | 作用 |
|------|------|
| `npm run dev` | 开发模式（热更新） |
| `node launch.js` | 一键构建 + 启动 |
| `npm run build` | 编译主进程 + 渲染进程 |
| `npx electron-builder --win nsis` | 打包标准版 Windows 安装包（install/） |
| `npx electron-builder --win nsis --config electron-builder.cli.yml` | 打包内置 Claude CLI 的完整版（install-cli/） |

## 常见问题

**Q: 聊天功能提示找不到 `claude` 命令？**
A: 请先安装 Claude Code CLI 并确认 `claude --version` 可正常执行。

**Q: 修改界面代码后重新启动没变化？**
A: 请使用 `node launch.js` 启动（每次会强制重新构建 renderer），或在开发模式下使用 `npm run dev` 实时热更新。

**Q: 如何修改版本号？**
A: 修改 `package.json` 中的 `version` 字段，重新打包即可。

## 许可证

MIT
