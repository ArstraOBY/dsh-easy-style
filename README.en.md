<p align="center">
  <a href="README.md">简体中文</a> · <b>English</b> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.ru.md">Русский</a> · <a href="README.ar.md">العربية</a>
</p>

<p align="center">
  <img src="assets/icon.png" width="112" height="112" alt="Easy Style dsh-easy-style icon">
</p>

<h1 align="center">Easy Style · dsh-easy-style</h1>

<p align="center">
  Give DeepSeek Harness a new atmosphere with <b>two switchable style packs, dynamic wallpapers, zoom and layout controls, readability enhancements, and handy Windows desktop tools</b>.
</p>

<p align="center">
  <sub>Qingxiao · ink-wash jade of the sword immortal　｜　Cyberpunk · neon of Night City</sub>
</p>

<p align="center">
  <a href="https://github.com/ArstraOBY/dsh-easy-style/releases/latest"><img alt="GitHub Release" src="https://img.shields.io/github/v/release/ArstraOBY/dsh-easy-style?style=flat-square&amp;logo=github&amp;label=release&amp;color=0F9D8A&amp;labelColor=0B1220"></a>
  <a href="https://www.npmjs.com/package/dsh-easy-style"><img alt="npm" src="https://img.shields.io/npm/v/dsh-easy-style?style=flat-square&amp;logo=npm&amp;label=npm&amp;color=0F9D8A&amp;labelColor=0B1220"></a>
  <a href="LICENSE"><img alt="License MIT" src="https://img.shields.io/badge/license-MIT-0F9D8A?style=flat-square&amp;labelColor=0B1220"></a>
  <a href="package.json"><img alt="DSH ^0.3.0-rc.2" src="https://img.shields.io/badge/DSH-%5E0.3.0--rc.2-0F9D8A?style=flat-square&amp;labelColor=0B1220"></a>
  <a href="#install"><img alt="Windows desktop tools" src="https://img.shields.io/badge/Windows-desktop%20tools-0F9D8A?style=flat-square&amp;logo=windows&amp;logoColor=white&amp;labelColor=0B1220"></a>
</p>

<p align="center">
  <a href="#install"><img alt="Quick start" src="https://img.shields.io/badge/Quick%20start-Install%20Easy%20Style-0F9D8A?style=for-the-badge&amp;labelColor=0B1220"></a>&emsp;<a href="https://www.npmjs.com/package/dsh-easy-style"><img alt="npm package" src="https://img.shields.io/badge/npm-dsh--easy--style-CB3837?style=for-the-badge&amp;logo=npm&amp;logoColor=white&amp;labelColor=0B1220"></a>&emsp;<a href="CHANGELOG.md"><img alt="Changelog" src="https://img.shields.io/badge/Changelog-View%20changes-0F9D8A?style=for-the-badge&amp;labelColor=0B1220"></a>
</p>

<br>

<h3 align="center">Three styles, one switch</h3>

<p align="center">
  <b>Qingxiao</b> blends the sword immortal, ink-wash jade and flowing light; <b>Cyberpunk</b> brings the neon, chamfered corners and rhythm of Night City into the interface; <b>Frostcrown</b> layers frost-blue glass and warm gold around Anastasya.<br>
  Each style pack ships its own grouped switches, sliders and text fields. Switch the whole look in one click or fine-tune it control by control.
</p>

<p align="center">
  <img src="docs/cards.png" width="100%" alt="Easy Style style cards">
</p>

<br>

<h3 align="center">Dynamic wallpapers that bring your workspace to life</h3>

<p align="center">
  Choose a local image or video folder, or discover installed Wallpaper Engine projects, and use them as the backdrop of DSH.<br>
  Enjoy rotation, seven transitions, fit modes, original video sound and volume controls, plus frame-rate, quality and anti-aliasing settings for your performance preference.
</p>

<br>

<h3 align="center">From the sidebar to the composer, make it yours</h3>

<p align="center">
  Resize the left sidebar, conversation area and right panel independently, with <b>Ctrl + wheel</b> pane zoom and a live zoom readout.<br>
  Global layout controls also tune conversation height, spacing above the composer and UI opacity, so content and wallpaper sit in the right proportions.
</p>

<br>

<h3 align="center">Built for long reading sessions and long waits</h3>

<p align="center">
  Keep messages pinned to the bottom; readability controls offer text shadow, bold, stroke, glow and letter spacing.<br>
  Customize the thinking indicator with the built-in <b>Whale Girl</b> animation and ten persona lines, or use your own icon packs, copy packs and text effects.
</p>

<br>

<h3 align="center">Handy Windows desktop tools</h3>

<p align="center">
  Manage DSH launch at startup and automatic maximize after launch under <b>Global Settings → System Optimization</b>.<br>
  Turning startup off also cleans up the DSH shortcut created by the plugin, and you can run <b>Clean startup items</b> manually.
</p>

## What else is inside

- **Five tabs, one place to tune everything:** Global Settings, Style Packs, Wallpaper, Playback and Personalization. Search in the top-right corner covers every tab.
- **Private and offline by default:** No telemetry, analytics or account system, and no conversation content is read or uploaded. Wallpaper and theme assets are served by the plugin locally.
- **Your choices are preserved:** Updates keep existing settings. New users get ready-to-use Whale Girl thinking defaults, while existing users keep their own thinking icon and copy selections.

<a id="install"></a>

## Install

### DSH Desktop

Open **Plugins → Plugin Market**, search for `dsh-easy-style` or “Easy Style”, then install and enable it. You will find it under **Settings → Easy Style**.

### DSH CLI

Run this in the same profile as your desktop client:

```sh
dsh plugin add dsh-easy-style@latest
```

The plugin id is `ui-easy-style`, and its settings live under **Settings → Easy Style**. Refresh or restart DSH after updating.

## Requirements

| Item | Requirement |
|---|---|
| DeepSeek Harness | `0.3.0-rc.2`, or a release in the same major line compatible with `^0.3.0-rc.2` |
| Node.js | `>=20`, for the plugin host package at runtime or when packaging |
| Windows desktop tools | Windows desktop DSH only; disabled on other platforms |
| Wallpaper Engine discovery | Optional; requires a local Wallpaper Engine installation |
| Video first-frame thumbnails | Optional; requires `ffmpeg` or `DSH_EASY_FFMPEG`; original videos still play without it |

## Privacy and network access

- The plugin has no telemetry, analytics or account system. It never uploads wallpapers, settings, conversations or usage data.
- Wallpapers are read only from local folders you choose and served by the local DSH service. Wallpaper Engine discovery reads only local installation and project files.
- **The only external request:** the Cyberpunk pack’s **MiSans Font** option is off by default. Only after you explicitly enable it under **Style Packs → Cyberpunk → MiSans Font** does the plugin request four MiSans styles hosted on `cdn.jsdelivr.net`; turning it off removes those requests immediately. Everything works fully offline otherwise, and fonts fall back to system fonts when offline.
- All other resources ship with the plugin. Enabling wallpapers or changing styles makes no external requests.

<details>
<summary><b>Settings, updates and uninstall</b></summary>
<br>

- **Settings and data:** Plugin settings are stored in DSH plugin storage. Windows system-optimization state is saved in `easy/system.json` under the DSH home directory.
- **Updates:** Releases follow SemVer on npm and are indexed by DSH Plugin Market. Update from the market or plugin manager in DSH Desktop; existing settings are preserved.
- **Uninstall:** Disable or uninstall `ui-easy-style` from the DSH Desktop plugin manager. If startup was enabled, turn it off or run **Clean startup items** under **Settings → Easy Style → Global Settings → System Optimization** first.
- **Full cleanup:** Uninstalling does not delete settings automatically. To remove them completely, delete the `easy` data directory under the DSH home directory after uninstalling and check that no DSH shortcut remains in the Startup folder.

</details>

## Development and feedback

- Development conventions, test contracts and architecture: [DEVELOPMENT.md](DEVELOPMENT.md)
- Release history: [CHANGELOG.md](CHANGELOG.md)
- Bug reports and feedback: [GitHub Issues](https://github.com/ArstraOBY/dsh-easy-style/issues)
- Source repository: [ArstraOBY/dsh-easy-style](https://github.com/ArstraOBY/dsh-easy-style)

## License

[MIT License](LICENSE). © 2025-2026 @ArstraOBY

<p align="center"><sub>Easy Style is a third-party community plugin and is not affiliated with or endorsed by DeepSeek.</sub></p>
