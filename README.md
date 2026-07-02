# 图片打码工具 - 项目说明

## 项目信息

- 中文名称：图片打码工具
- 项目目录：`yuan-image-redactor`
- 项目位置：`D:\dev\yuan-tools\yuan-image-redactor`
- 交付类型：Web 静态版 + Windows 桌面 EXE 版

## 项目目的

这个工具用于给图片中的敏感区域快速打码，适合处理截图、证件局部信息、聊天记录、订单信息、后台页面截图等需要脱敏后再分享的图片。

## 技术栈

- Svelte + TypeScript + Vite：共享 Web UI
- Tauri v2 + Rust：Windows 桌面应用壳
- Canvas：本地图片渲染、马赛克处理和导出
- Vitest：核心逻辑测试

## 核心功能

- 一次选择多张图片
- 左侧缩略图列表展示
- 点击缩略图切换当前编辑图片
- 在大图上拖拽区域进行马赛克打码
- 每张图片独立记录打码次数
- 支持撤销当前图片最后一次打码
- 支持保存当前图片和保存全部有修改图片
- 标记原图、未保存、已保存、新修改状态
- 从缩略图列表移除图片时不会删除本地原图

## 隐私和文件行为

图片处理完全在本地完成。Web 版使用浏览器本地能力处理，桌面版使用本地 WebView 处理，不会默认上传图片。

保存时不会覆盖原始文件，而是导出一个新的 PNG 副本，文件名格式为：

```text
原文件名-redacted.png
```

## 目录结构

```text
yuan-image-redactor/
  src/
  src-tauri/
  tests/
  scripts/
  release/
    html/
    win/
  README.md
  工具使用说明.md
```

## 常用命令

```text
npm run test
npm run build
npm run release:web
cargo test
npm run release:win
```

## 交付目录

```text
release/html
release/win
```

`release/html` 用于网站静态部署。`release/win` 包含 Windows 桌面版 EXE 和说明文档。

## 已知限制

- 当前保存动作使用浏览器或 WebView 下载机制，具体保存位置由系统或浏览器下载设置决定。
- 当前导出统一为 PNG 格式。
- 当前只支持撤销最后一次打码，不支持跨多步可视化历史面板。
- 当前没有手动选择保存目录的原生弹窗，后续可以使用 Tauri 文件保存插件增强。

## 后续优化方向

- 增加“另存为”原生保存窗口。
- 增加笔刷打码、矩形框样式、模糊强度调节。
- 增加批量导出 ZIP。
- 增加可视化历史记录面板。
- 增加快捷键提示和内置帮助入口。
