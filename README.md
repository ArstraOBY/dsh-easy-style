<p align="center">
  <b>简体中文</b> · <a href="README.en.md">English</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.ru.md">Русский</a> · <a href="README.ar.md">العربية</a>
</p>

# 简单风格 · dsh-easy-style

为 **DeepSeek Harness Web UI** 提供一套可切换的风格框架：三套完整的风格包、动态壁纸与播放控制、全局与分栏缩放、可读性增强，以及 Windows 桌面版的自启动与窗口最大化工具。

![简单风格设置界面](docs/cards.png)

## 功能

- **三套风格包**：清宵（剑仙水墨青玉）、赛博朋克（夜之城霓虹）与冰皇（霜冕昭苏）。在「风格包」页点击卡片即可整套切换，每套风格都有自己独立的分组开关、滑杆与文本框，可逐项调整或一键关闭某项增强。
- **动态壁纸**：在本机选择图片或视频文件夹进行扫描，支持轮播、切换过渡、填充方式与播放性能设置；可播放声音（带音量/静音控制），并可发现已安装的 Wallpaper Engine 的本地壁纸工程。视频缩略图在检测到 `ffmpeg` 时生成。
- **缩放与布局**：分别调整左侧栏、对话区与右侧面板的缩放比例，支持 Ctrl + 滚轮分栏缩放与缩放提示；「全局设置 → 全局布局」中还可调整对话高度（对话文本区与输入框之间的留白）、留白高度与界面不透明度。
- **阅读与个性化**：消息自动贴底、界面自定义（可读性/对比度增强）、自定义思考文案与效果字形等选项都在「个性化」页。
- **Windows 桌面便捷功能**：在「全局设置 → 系统优化」中管理 DSH 的开机自启动（关闭时会清理属于 DSH 的启动快捷方式，也可手动「清理启动项」）与启动后自动最大化窗口。非 Windows 平台会禁用这两项。
- **五个分页签**：全局设置、风格包、壁纸、播放、个性化。设置页右上角搜索会搜索全部页签。

## 环境要求

- DeepSeek Harness **0.3.0-rc.2** 或同一大版本内与 `^0.3.0-rc.2` 兼容的版本（见 `engines.dsh`）。
- 插件宿主包要求 Node.js `>=20`（仅在运行/打包插件的环境中生效）。
- 自启动与启动后最大化仅支持 **Windows 桌面版** 的 DeepSeek Harness。
- Wallpaper Engine 工程发现依赖本机安装的 Wallpaper Engine；视频首帧缩略图需要可用的 `ffmpeg`（或通过环境变量 `DSH_EASY_FFMPEG` 指定路径），没有时仍可正常播放原视频。

## 安装

推荐在 DSH Desktop 的插件入口安装：打开 **插件 → 插件市场（Plugin Market）**，搜索「简单风格」或 `dsh-easy-style`，点击安装并启用。安装后在 **设置 → 简单风格** 中使用。

当前版本为 `0.36.36`，对应 npm 包 `dsh-easy-style`。若通过 DSH CLI 安装，请在与桌面端相同的 profile 下执行，并带上确切版本以避免新版本索引延迟：

```sh
dsh plugin add dsh-easy-style@0.36.36
```

插件 id 为 `ui-easy-style`，风格包入口位于 **设置 → 简单风格**。更新后刷新或重启 DSH 即可生效。

## 隐私与网络访问

- 插件没有遥测、统计或账号系统，不会上传壁纸、设置、会话内容或使用数据。
- 壁纸只从你主动选择的本机文件夹读取，并由本机 DSH 服务提供播放；Wallpaper Engine 扫描仅读取本机安装信息与工程文件。
- **唯一的外部网络请求**：赛博朋克风格包中的「MiSans 字体」开关默认关闭。只有你在「风格包 → 赛博朋克 → MiSans 字体」中明确开启后，插件才会注入指向 `cdn.jsdelivr.net` 的 4 个 MiSans 字体样式请求；关闭开关会立即移除这些请求。不开启时所有功能完全离线可用，断网时字体会回退到系统字体。
- 除此以外，插件运行所需的资源都随插件包提供；启用壁纸/风格等设置不会发起外部请求。

## 配置与数据

插件设置保存在 DSH 的插件存储中；Windows 系统优化状态保存在 DSH 主目录下的 `easy/system.json`。卸载插件不会自动删除这些数据；如需彻底清理，可在卸载后删除该 `easy` 数据目录，并确认启动文件夹中没有残留的 DSH 快捷方式。

## 更新

项目使用语义化版本发布到 npm，并由 DSH 插件市场索引。新版本发布后，在 DSH Desktop 的插件市场/插件管理里更新（或重新安装指定版本）。更新会保留你的已有设置。

## 卸载

在 DSH Desktop 的插件管理中停用或卸载 `ui-easy-style`（`dsh-easy-style`）。若曾开启开机自启，建议先在「设置 → 简单风格 → 全局设置 → 系统优化」中关闭开关或执行「清理启动项」，再卸载插件。

## 开发与版本记录

- 开发约定、测试契约与架构说明：[DEVELOPMENT.md](https://github.com/ArstraOBY/dsh-easy-style/blob/main/DEVELOPMENT.md)
- 版本变更记录：[CHANGELOG.md](https://github.com/ArstraOBY/dsh-easy-style/blob/main/CHANGELOG.md)
- 问题反馈：[GitHub Issues](https://github.com/ArstraOBY/dsh-easy-style/issues)

## 许可证

MIT © 2025-2026 @ArstraOBY
