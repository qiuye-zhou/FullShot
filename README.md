# FullShot · 整页截图转 PDF

> [!IMPORTANT]
> **本项目已迁移至 [Extory](https://github.com/qiuye-zhou/Extory)**，新仓库路径为 `extensions/fullshot`。
> Extory 是一套浏览器扩展 monorepo，FullShot 在其中作为功能包维护，同时提供独立扩展与聚合工具箱（combined）两种构建形态。
> 本仓库已停止维护，后续更新（issue / PR / release）请前往 Extory 仓库。

<p align="center">
  <img src="public/logo-128.png" alt="FullShot" width="96" height="96" />
</p>

<p align="center">
  一个基于 Manifest V3 的浏览器扩展：一键截取网页整页内容，在预览页自由分页、旋转、删页，并导出为 PDF 或整页长图。
</p>

<p align="center">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-171717" />
  <img alt="Vue 3" src="https://img.shields.io/badge/Vue-3-42b883" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6-3178c6" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-646cff" />
  <img alt="License" src="https://img.shields.io/badge/License-GPL--3.0-171717" />
</p>

## 功能特性

- **整页截图**：自动滚动页面、预加载懒加载图片，再逐屏拼接成完整长页面。
- **右键即用**：网页右键菜单选择「整页截图并生成 PDF」，无需先打开扩展面板。
- **预览编辑**：截图完成后自动打开预览页，支持分页预览、单页旋转、删除页面与恢复删除。
- **灵活导出**：支持 A4 / A3 / Letter / Legal 纸张、横竖方向、页边距、DPI（150 / 200 / 300）与 JPEG 质量调节。
- **页眉页脚**：可选添加页面标题与日期、来源网址与页码。
- **双格式输出**：导出分页 PDF，或直接导出整页 PNG 长图。
- **历史记录**：自动保存最近的截图任务，可在弹窗中快速重新打开，保留条数可配置。
- **隐私优先**：截图、拼接、PDF 生成全部在本地浏览器内完成，不上传任何数据。

## 工作原理

扩展由四部分组成：弹窗 / 右键菜单触发截图、内容脚本负责滚动与逐屏采集、后台 Service Worker 负责调度与存储、预览页负责拼接与导出。

```mermaid
flowchart LR
  A[弹窗按钮 / 右键菜单] --> B[Background Service Worker]
  B --> C[Content Script]
  C --> D[预滚动加载<br/>懒加载图片]
  D --> E[逐屏 captureVisibleTab]
  E --> F[隐藏固定悬浮元素<br/>避免重复出现]
  F --> G[截图分片写入<br/>chrome.storage.local]
  G --> H[打开预览页 Viewer]
  H --> I[按纸张分页渲染 Canvas]
  I --> J[导出 PDF / PNG]
```

关键实现点：

- 内容脚本先预滚动到页面底部触发图片懒加载，并等待图片与字体就绪。
- 按视口逐屏滚动截图，相邻两屏保留少量重叠，避免内容被截断。
- 第一屏之后隐藏 `position: fixed` / `sticky` 的悬浮元素，避免页头在长图中重复出现。
- 预览页把分片图片解码为 `ImageBitmap`，按纸张尺寸裁切绘制到 Canvas，再通过内置的轻量 PDF 生成器（`DCTDecode` 直接嵌入 JPEG）输出 PDF，无需任何第三方 PDF 依赖。

## 快速开始

### 环境要求

- Node.js（建议 20 及以上）
- [pnpm](https://pnpm.io/)

### 安装依赖

```bash
pnpm install
```

### 构建扩展

```bash
pnpm build
```

构建完成后，所有产物位于仓库根目录的 `extension/` 文件夹：

```
extension/
├── manifest.json
├── assets/            # 图标等静态资源
└── dist/
    ├── popup/         # 扩展弹窗
    ├── viewer/        # 截图预览编辑页
    ├── newtab/        # 新标签页示例
    ├── background/    # 后台 Service Worker
    └── content-scripts/
```

### 在浏览器中加载

1. 打开 `chrome://extensions`（Edge 为 `edge://extensions`）。
2. 开启右上角「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择项目根目录下的 `extension/` 文件夹。
4. 固定 FullShot 图标到工具栏，方便随时使用。

> 修改代码后重新执行 `pnpm build`，并在扩展管理页点击「重新加载」即可生效。

### 开发模式（Vite 热更新）

开发模式下扩展页面通过本地 Vite 服务加载，修改 Vue 代码可热更新：

```bash
# 终端 1：生成 manifest 与指向本地服务的入口页面
pnpm exec esno scripts/prepare.ts

# 终端 2：启动 Vite 开发服务器（默认端口 2233）
pnpm exec vite
```

然后在浏览器中加载 `extension/` 目录。端口可通过环境变量 `PORT` 调整，例如 `PORT=3000 pnpm exec vite`。

## 使用方式

1. **开始截图**：点击工具栏中的 FullShot 图标 → 「开始整页截图」；或在网页任意位置右键 → 「整页截图并生成 PDF」。
2. **保持页面在前台**：截图过程中请勿切换标签页，按 `Esc` 可取消。
3. **预览与调整**：截图完成后会自动打开预览页，左侧可设置纸张、方向、边距、DPI、JPEG 质量与页眉页脚；每页卡片支持旋转、删除，删除后可恢复。
4. **导出**：点击右上角「下载 PDF」导出分页文档，或「导出整页 PNG」导出完整长图。

弹窗中还提供「最近记录」，可重新打开历史截图；保留条数可在弹窗内调整（默认 5 条，弹窗上限 20 条）。

## 可用脚本

| 命令 | 说明 |
| --- | --- |
| `pnpm build` | 生产构建，输出到 `extension/` |
| `pnpm build:web` | 仅执行 Vite 构建 |
| `pnpm build:prepare` | 生成 manifest、复制静态资源与后台脚本 |
| `pnpm preview` | 预览构建后的页面 |
| `pnpm typecheck` | TypeScript 类型检查 |
| `pnpm lint` | ESLint 检查并自动修复 |
| `pnpm format` | Prettier 格式化 |
| `pnpm format:check` | 检查格式是否符合规范 |
| `pnpm clear` | 清理 `extension/` 构建产物 |

## 项目结构

```
FullShot/
├── public/                  # 扩展图标等静态资源
├── scripts/
│   ├── manifest.ts          # 输出 manifest.json
│   ├── prepare.ts           # 构建准备：复制资源、后台与内容脚本
│   └── utils.ts             # 路径、环境与端口等工具
├── src/
│   ├── manifest.ts          # manifest 配置定义
│   ├── background/          # 后台 Service Worker：菜单、截图调度、进度角标
│   ├── content-scripts/     # 内容脚本：预加载、逐屏截图、固定元素处理
│   ├── popup/               # 扩展弹窗：开始截图、历史记录
│   ├── viewer/              # 预览编辑页：分页渲染、PDF / PNG 导出
│   ├── newtab/              # 新标签页模板示例
│   ├── utils/               # 截图数据结构、存储、PDF 生成工具
│   ├── assets/              # 页面内使用的 SVG 资源
│   └── style/               # 全局样式（Tailwind CSS）
├── vite.config.ts           # Vite 多入口构建配置
└── package.json
```

## 权限说明

| 权限 | 用途 |
| --- | --- |
| `tabs` / `activeTab` | 获取当前标签页并触发截图 |
| `scripting` | 在页面中按需注入内容脚本 |
| `storage` / `unlimitedStorage` | 本地保存截图分片与历史记录 |
| `contextMenus` | 注册右键菜单 |
| `<all_urls>` | 在目标网页上截图与注入脚本 |

所有截图与导出均在本地完成，不会向任何服务器发送数据。

## 已知限制

- 浏览器内部页面（`chrome://`、`edge://`、扩展商店等）无法截图。
- 截图依赖 `captureVisibleTab`，期间页面必须保持在前台；切换标签页会导致失败。
- 单次最多截取约 24000 CSS px 高度、80 屏，超长页面会被截断。
- 整页 PNG 导出在超长或超宽时会自动按比例缩小，以控制内存占用。
- 固定悬浮元素仅在首屏之后隐藏；若页面结构特殊，可能出现少量重复或缺失。

## 常见问题

**提示「当前页面不支持截图」？**

浏览器内部页面或扩展商店受浏览器限制，无法截图，请切换到普通网页后重试。

**提示「截图过程中标签页被切换」？**

截图期间请保持目标页面在前台可见，不要最小化窗口或切换标签页。

**预览页提示「截图数据不存在」？**

历史记录会按保留条数自动清理旧任务，截图数据被清理后需重新截图。

**历史记录在哪里？**

数据保存在 `chrome.storage.local`，键名前缀为 `fullshot:`，可在弹窗的「最近记录」中查看。

## 技术栈

Vue 3 · TypeScript · Vite · Pinia · Tailwind CSS 4 · webextension-polyfill · Manifest V3

## 许可证

[GPL-3.0](LICENSE)
