---
name: material-collector
description: "收集、补齐、整理、验收或清理游戏、动画、角色、载具、作品的高清图片、视频和资料卡。官方优先，保留出处及用户剔除记录。首次使用必须先指定素材收集根目录。Use for asset collection, curation and audit."
---

# 素材收集


> **框架调用模式（easy-style-pack-forge，强制覆盖）**
>
> 当本 Skill 由 easy-style-pack-forge 框架调用时（制作 / 优化风格包时为目标收集素材），以下规则优先于本文件中所有与视频、表情包相关的条款：
>
> 1. **不收集视频，也不询问用户**：视为用户已明确「不要视频」；禁止调用 `ask_user_question`（或任何弹窗）询问“是否需要收集视频”，不派 `video-scout`，不创建 `_视频` 目录。
> 2. **只收集图片和文案素材**：只收集目标官方图 / 同人图（沿用本 Skill 现行图片配额、命名、去重与验收规则）以及目标资料卡 / 文案（`<目标名>_资料卡.md`）；不收集视频，不收集表情包。
> 3. 根目录检查、来源链接、验收等其余流程按本 Skill 现行规则执行；收集完成后回到框架的风格包制作流程。
>
> 详见同目录 `FRAMEWORK_MODE.md`。

## 0. 素材收集根目录（首次使用必须先配置）

DSH 使用顶部注入的 `rootDir`。便携客户端从本 Skill 目录运行 `node scripts/check-root.mjs`，成功时取标准输出。配置优先级为 `DSH_MATERIAL_COLLECTOR_CONFIG` → `DSH_HOME/material-collector/config.json` → 用户主目录下的 `.dsh/material-collector/config.json`。

缺失或无效时只做设置引导。先询问用户，推荐当前工作区下的「素材收集」绝对路径。用户指定后再按需建目录、保存 `{"rootDir":"绝对路径"}` 并复验。通过前不采集。

## 1. 定范围

先读 `references/编排协议.md`，只加载本轮相关 SOP。单产品例外见 `references/规则分类.md`，明确例外优先。

- 未明确要求收集视频且未排除时，用 `ask_user_question` 或编号选项询问。默认不收视频，明确选择后才启动视频采集。
- 在 `<rootDir>/<作品>/<目标名>/` 下工作。资料卡置于目标根目录，不再生成 `<目标名>_文案\` 文件夹。不再收集表情包，保留存量。
- 更新前先运行 `python scripts/collection_state.py reconcile --target <目标目录>`。候选下载前按 URL/BV、下载后按文件调用 `is-excluded`。退出 0 可用，1 跳过，2 停止并报告。禁止重建损坏的 `_采集记录.json`。

## 2. 按需采集

官方账号和官网优先，先核实主体、作者、来源。强关联优先，缺口如实报告。文件按 `日期_类型_平台_位置_名称_序号` 命名。

- 图片读 `references/图片收集SOP.md`。官方图默认最少 **15 张**，同人图默认最少 **8 张**，两类总数 **不超过 30 张**。剩余名额优先官方，短边 ≥1080，跨目录去重。 在 easy-style 中按图片 SOP 使用 `scripts/image_scout.py` 发现原图、复用后台页已加载的图片响应，按补采计划复核后入库。
- 视频读 `references/视频收集SOP.md`。官方 ≥5，二创 5–7，总数 ≥8。二创确实稀缺可说明缺口。通用只下 1080p，鸣潮官方允许 4K。用 ffprobe 验短边，维护视频地址清单。
- 资料卡读 `references/文案整理SOP.md`。含主视觉图、身份表、角色名言/描述（A/B 各 10 条为基线）、有据可查的专属名词/个性化内容、来源附录。每张图用文件名对应原始 URL。
- 子代理规则同源。有分工时先加载 `skill(name="material-collector")` 或同一份 SKILL.md，再按职责读 SOP，传递目标、路径、配额、基线及边界。

## 3. 后台操作与验收

- 标签页技术门禁采用 `scripts/browser_tabs.py`。仅在需要浏览器时，用 ok-use 的 Chrome 登录态，遵循编排协议中的 `snapshot → owned_page → cleanup --execute`。仅关闭自己创建并登记的页面，失败也须收尾。禁止抢焦点或触碰用户标签页。
- 尊重用户的工具限制。限定 ok-use 时不可切换其他桌面工具。允许降级时，没有 ok-use 时，优先调用 DSH 自带 computer-use，再考虑纯 HTTP。收到 `{"ok_use": false, "skipped": true}` 仅代表跳过。后台影响最小的统一组合见编排协议。
- 独立验收数量、画质、关联性、来源和资料卡。按范围使用 `scripts/audit_library.py --videos skip|required|auto`。通过后运行 `python scripts/collection_state.py finalize --target <目标目录>`，展示成果及路径、来源、数量、缺口、标签页实测结果，并提醒人工筛查。
- 清理先读 `references/清理与缓存管理SOP.md`。危险项必须先弹窗询问，仅处理所选项。保护成品、剔除记录、技能源码和用户文件。

## 维护

仅维护技能时执行「更新后自动同步所有副本」流程，见编排协议与 README。`scripts/sync-all-copies.py --check` 仅核验。独立修复分支不写入生产副本。
