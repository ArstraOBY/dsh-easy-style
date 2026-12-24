# 框架调用模式（easy-style-pack-forge）

本目录是 **easy-style-pack-forge** 内嵌的 **material-collector** 素材收集 Skill 副本（版本见 `VENDOR.json`）。

## 何时调用

制作或优化风格包、而目标图片/文案素材尚不齐备时，先按本目录 `SKILL.md` 的流程为目标收集素材；**由框架调用时以下规则覆盖上游所有视频/表情包条款**。

## 覆盖规则（强制）

1. **不收集视频，也不询问**：视为用户已明确「不要视频」——不得调用 `ask_user_question` 或任何弹窗询问“是否需要收集视频”，不派 `video-scout`，不创建 `_视频` 目录，不写 `视频地址.txt`。
2. **只收集图片与文案素材**：仅收集目标官方图 / 同人图（沿用素材收集 Skill 现行的图片配额 15/8/30、短边 ≥1080、命名、去重、验收规范）以及目标资料卡 / 文案 `<目标名>_资料卡.md`；不收集视频，不收集表情包。
3. 素材收集根目录仍按本机配置读取；未配置时按 Skill 规则先让用户指定根目录。
4. 其余流程（来源链接、验收、人工复核提醒、采集记录）按 Skill 现行规则执行；收集完成后继续框架的风格包制作流程。

## 版本同步

素材收集 Skill 源（`ArstraOBY-Studio-Skills/skills/material-collector` 的 `package.json` 版本）更新后，在框架目录运行：

```sh
node tools/sync-material-skill.mjs
```

脚本会重拷贝上游文件、重新注入本模式说明并更新 `VENDOR.json`；`node tools/selfcheck.mjs` 会比对内嵌版本与源版本，不一致时提示运行该命令。
