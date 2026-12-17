# 版本记录

## 0.36.16

按「残留审查」的汇报做清理，不改运行时行为。

### 源码清理

- `lib/client.js` 的 `paintLooseSurfaces()`：删掉 0.36.4 移除 `dialSurface` 后遗留的过期注释（「full-screen floating layer ... gets 15 points」「settings-style page is opaque itself ...」）和无用变量 `const share`；上方函数说明改回当前实际行为。
- `lib/client.wallpaper.js`：`::before` 已改为清空，对应注释不再说它「carries the tint rule」。

### 文档修正

- `README.md`：当前版本与安装命令由 `0.25.0` 更正为 `0.36.16`。
- `DEVELOPMENT.md`：`applyUiAlpha()` 挂 `data-easy-ui` 的宿主由 `<html>` 更正为 `body`；`::before`/`::after` 的着色描述改为「`::after` 保留 `color-mix`，`::before` 已清空」。

### 旧探针与变异脚本

- `scripts/probe-ui-layout.mjs`：默认值期望 30% / 0.3 更新为 15% / 0.15，frame 默认着色断言范围同步改为约 15%。
- `scripts/probe-ui-cascade.mjs`：标题栏带 `::before` 在 30% 时的断言由「应有 tint」改为「必须透明」。
- `scripts/mutate-0250.mjs`、`scripts/mutate-0251.mjs`：锚点同步到当前源码（默认值、兜底百分比、壁纸清空规则、标题栏清空、plate 规则等）；`mutate-0251` 中原「把标题栏带加回清空列表」的过时变异，替换为「让标题栏带恢复 tint」。
- 实跑结果：`mutate-0250.mjs` 11/11 CAUGHT；`mutate-0251.mjs` 8/8 CAUGHT；两个 UI 探针均输出 OK。

### 删除的调试产物

根目录 `diagnose-ui.txt`、`diagnose-plugin-page.txt`，以及未引用的 `*-compare.png`（`card-alpha-compare.png`、`card-bg-compare.png`、`glow-compare.png`、`sweep-band-compare.png`、`sweep-color-compare.png`）。

### 验证

`scripts/check.mjs` 1431 条断言，0 失败；运行时行为与 0.36.15 相同。

## 0.36.15

两项配置调整。

### 1 · 界面不透明度默认值改为 15%

`UI_ALPHA.def` 从 30 改为 15，连带同步 CSS 里 `--easy-ui-a` / `--easy-ui-frac` 的兜底值（30% / 0.3 → 15% / 0.15），这样变量缺失时的默认也与设置项一致。

实测（全新配置、`easy-cfg` 无 `uiAlpha` 的探针环境）：`--easy-ui-a` 为 `15%`、`--easy-ui-frac` 为 `0.15`。已经手动保存过 `uiAlpha` 的配置不受影响，仍按存储值显示。

### 2 · AccountMenu / 设置页的 +15% 设置已不存在

0.36.0 曾给设置页和账号菜单加过「设定值 +15%」的 `dialSurface`；它已在 0.36.4 取消移除。当前版本里 `dialSurface`、`SURFACE_OVERLAY_EXTRA/SHARE`、`data-easy-panel-alpha` 均已不存在，但 `surfaceTint(extra)` / `markSurface(el, extra)` 还留着没人使用的 `extra` 分支。本次把那两个未使用的参数及旧注释一并删掉，现在只有按设定值着色这一条路径。

### 断言

1431 条，0 失败。原有默认值断言同步改为 15%；新增「the tint has no extra-alpha path left」守卫。

变异验证 2/2：
- 把 def 改回 30 → 「界面不透明度 ships at 15%…」断言拦住
- 把 `surfaceTint()` 改回带 `extra` 参数 → 新守卫拦住

## 0.36.14

小鲸鱼计费插件（`dsh-whale-widget`）右下角挂件的底板是我们自己加的，已修。

### 原因

`paintLooseSurfaces()` 会扫描 `body` 下的透明定位浮层，给它们补界面不透明度的底色。小鲸鱼挂件的根节点 `dshwv-root` 正好符合条件（`body` 直接子级、`position: fixed`、透明、有文字），于是被 `markSurface` 标成 `data-easy-surface="on"`，连带内层 `dshwv-body` 也被标上——两者都因此带上了圆角和 `color(srgb … / --easy-ui-a)` 底色。

实测（真实配置副本探针，壁纸开启、界面不透明度 30%）：

- `dshwv-root` 250×250 `mark=on` `bg=color(srgb … / 0.15 或 0.3)`
- `dshwv-body` 同样 `mark=on`
- 该 widget 子树里共 2 个被标记节点

### 改动

把小鲸鱼插件自己的 `dshwv-` 类前缀加入 `SURFACE_YIELD_MATCH` 让路名单，并在 `paintLooseSurfaces()` 的 `consider` 开头加 `if (surfaceYields(top)) return;`。`dshwv-` 是该插件固定命名（`dshwv-root` / `dshwv-body` / `dshwv-pop` 等），不是哈希类名。

### 验证

重启探针后，uiAlpha 30%：

```
dshwv-root  250x250  bg=rgba(0, 0, 0, 0)  mark=-  inline=-
dshwv-body  250x250  bg=rgba(0, 0, 0, 0)  mark=-  inline=-
dshwv-pop   250x171  bg=rgba(0, 0, 0, 0)  mark=-
marked nodes in dshwv subtree: 0
其余标记节点 62 个（余额卡、footArea 等仍正常着色）
```

### 断言

1430 条，0 失败。新增两条守卫（让路名单包含 `dshwv-`、`paintLooseSurfaces` 调用 `surfaceYields`），两条变异验证均被拦住。

## 0.36.13

根因找到并已验证：插件页顶部那块黑底是 **`[data-plugin-bar]::before` 伪元素**画出来的，不是任何一个真实元素的背景。

### 证据

用你真实 Local Storage 的副本起了一个独立探针（`uiAlpha` 0% 和 30%、壁纸开启），打开「插件」页后：

- `getComputedStyle(bar, "::before")` → `content:""`、`background-color: rgb(21, 21, 23)`、`size: 1996px × 163px`、`position: absolute`
- 页面里**没有任何真实元素**在顶部 300px 内有非透明背景（只有 frame 的 0% 混色和壁纸 scrim）
- 该元素带稳定属性 `data-plugin-bar="true"`

之前所有清空规则都只命中真实元素（`frame *`），伪元素不属于元素选择器，**所以一直是透明规则外的漏网之鱼**——无论换命名规则、颜色判据、几何判据，都触不到它。此前怀疑的 `Z7igRG_pane` 是另一层（dsh-better-sidebar 的底部工作台面板），不是顶部黑块的来源。

### 改动

在 hub 样式表里新增（`lib/client.js`）：

```css
body[data-easy-ui="on"] [data-plugin-bar]::before,
body[data-easy-ui="on"] [data-plugin-bar]::after {
  background-color: transparent !important;
  background-image: none !important;
}
```

只点名带 `data-plugin-bar` 的宿主组件，不碰其他伪元素（如主题包会话行指示条、费用进度点等）。

### 验证

在真实配置副本的探针里（壁纸开启）：

| 界面不透明度 | `[data-plugin-bar]::before` 背景 | frame 背景 |
|---|---|---|
| 0% | `rgba(0, 0, 0, 0)` | `color(srgb 0 0 0 / 0)` |
| 30% | `rgba(0, 0, 0, 0)` | `color(srgb … / 0.3)` |

截图确认黑块消失，标题与「已安装 / 插件市场」直接透出壁纸。

### 断言

1428 条，0 失败。新增一条守卫锁住 `::before`/`::after` 的清空规则；变异验证：把选择器改坏 → 断言拦住。

## 0.36.6

方案 A：四处区域改为全透明。实测数据先行——它们此前**全部**是 `mark=on` + `alpha 0.30`，都是被「有边框/圆角就加底」那条判据盖上去的。

### 1 · 顶部标题栏

`_frame::before` 是一个 40px 高的带。它此前**故意**带 tint（源码注释写明是保留的），现在改为清空。

两条规则都要改，因为它们分别管两种模式：
- `lib/client.js`（底板模式）
- `lib/client.wallpaper.js`（壁纸模式）

`::after` 是尾部边缘，不是标题栏，**保留 tint**。

实测：`::before bg = rgba(0, 0, 0, 0)`，而 `frame` 本身仍是 `color(srgb … / 0.3)`——滑块继续有效。

### 2 · 左上「新会话」

加了让路名单 `SURFACE_YIELD_MATCH = ["newSession", "pageBar", "panelEntry"]`：元素若在名单容器内，`markSurface` 直接跳过。

实测：`wtg9ga_newSessionRow  bg=rgba(0,0,0,0)  mark=-`。

### 3 · 插件页顶部

`V7pFBG_pageBar`（2792×130，含刷新按钮、标题、已安装/插件市场两个 tab）。

实测：**`painted inside pageBar: 0`**。

### 4 · 余额卡保持不变

`cm-bbox  bg=color(srgb … / 0.3)  mark=on` —— 仍按设定值上色。让路名单只影响那三处，没有波及数据卡片。

### 断言

1427 条，0 失败。新增两条守卫（让路名单的内容、组件流程必须真的调用它），并把「标题栏必须带 tint」的旧断言反转为「标题栏必须清空、尾部边缘必须保留 tint」。

### 盲区

壁纸模式（`data-easy-wall`）的规则也改了，但我在探针里没能成功切过去——`localStorage` 里壁纸记录的结构和我写的不一致，门控始终是 off。**壁纸模式下的四处未逐个验证。**

## 0.36.5

柱状条：这次改对了文件。

### 之前十几轮改错了对象

我一直在改 `lib/client.js` 里那条依赖 `:has(#easy-plate-layer)` 的清空规则——那是**底板**模式的。

壁纸模式有**自己的一条**整树清空，在 `lib/client.wallpaper.js:356`，门控是 `body[data-easy-wall][data-easy-ui="on"]`。两条互不相干。

你的「点掉壁纸就看见了」直接指认了这条：关掉壁纸门控消失，柱子回来。

### 改法

壁纸那条清空同样豁免 `[class*='lc-']`——context 包自己的命名前缀，不是宿主哈希。

**验证**（壁纸开启下，合成元素）：

| | 容器背景 | 柱子保留 |
|---|---|---|
| 带 `lc-` class | `rgb(30,30,34)` 保留 | **8 / 8** |
| 不带（对照） | `rgba(0,0,0,0)` 被清 | 0 / 4 |

规则本身按预期工作。

### 盲区

合成的柱子我给了 `lc-bar`。**真实的柱状条是否也用 `lc-` 前缀，我没有证据**——那个挂件在我的探针里始终不出现。如果重启后柱子还是不见，说明它不用这个前缀，那就需要一次真实抓取（诊断脚本里那一节）。

### 断言

1425 条，0 失败。两条新守卫：壁纸清空必须带这个豁免，且**只允许一个**包被豁免。

## 0.36.4

三条验收反馈。

### 1 · 取消设置页与账号菜单的额外不透明度

`dialSurface` 整套删掉了：`SURFACE_OVERLAY_SHARE`、`SURFACE_OVERLAY_EXTRA`、`releasePanels`、以及 `data-easy-panel-alpha` 属性都不再存在。这两处现在是**普通表面**——清空规则让它们透明，`markSurface` 给它们设定值的 alpha，没有 +15。

### 2 · 插件列表页顶部

上一版为了救柱状条，把清空规则改成了 `*:not(:empty)`——只清有子元素或文字的元素。这豁免了**空 div**，而插件列表页的 tab 指示器正是个空 div（`_095geW_indicator`，120×30，`rgb(53,54,56)`），于是它留着不透明背景。**这就是你说的「顶部一大块」。**

`:not(:empty)` 已回退。实测该元素现在 `color(srgb … / 0.3)`、`mark=on`。

### 3 · 柱状条

`:not(:empty)` 没救回来（说明柱子不是空 div，我判断错了）。改用**按包前缀豁免**：清空规则不再命中 `[class*="lc-"]`。

`lc-` 是 context 插件自己的命名（`lc-card`、`lc-pulse`、`lc-cmd-card`、`lc-ov-*`），不是宿主的哈希，所以这条豁免是稳定的。断言里加了一条：这个豁免**只允许有一个**，且必须是 `lc-`。

**未真机验证**——那个挂件在我的探针里始终不出现，我造不出它。

### 断言

1423 条，0 失败。

## 0.36.3

修插话那一行。

### 插话行没有跟随界面不透明度

那一行是 `QueueDock` 组件，长在 composer 卡片里。清空规则把它清成透明，而它周围都跟着设定值,所以显得它没生效。

从安装的客户端源码里确认了它的稳定属性——`data-queue-dock`，以及排队回显的 `data-submission-echo`。两者都直接标记，不需要猜哈希类名；内层那个真正绘制背景的 `.panel` 也一并标记。

**验证**：这一行只在真有排队消息时出现，探针里造不出来。用同属性的合成元素验证了规则路径——外层 dock 与内层面板都拿到 `color(srgb … / 0.3)`、`data-easy-surface="on"`。

### 断言

1424 条，0 失败。新增一条守住这两个属性名和「外层 + 内层都标记」。

### 仍未做

- **侧边栏 → 插件 顶部一大块**：没定位到。
- **AccountMenu**：仍未查明。

## 0.36.2

修 context 挂件的柱状条。另外两项未做（见末）。

### 柱状条消失

清空规则是整树 `frame *`，把每个元素的 `background-color` 都清成透明。而 context 挂件的柱状条就是**空的 `<div>` 用自己的背景色画的**——没有子元素、没有文字，所以没有任何东西替它兜底，清完就整片消失，只剩标签文字。截图里正是这个症状：文字在、柱子没了。

改成 `*:not(:empty)`：只有**持有子元素或文字**的元素让路，完全空的元素保留自己的填充。

- 需要透明的都是容器，容器必然有子元素 → 仍然透明
- 柱状条、图标、装饰条是空元素 → 保住了

**副作用验证**（底板开启、uiAlpha 30%、窗口最大化）：frame 内 36 个仍有背景的元素**全部是我们主动标记的组件**（代码块、余额卡、输入框、气泡），`empty=n`；没有一个空元素偷偷留下背景。

### 断言

1423 条，0 失败。新增一条守住 `:not(:empty)`，并反向断言旧的整树写法不得回来。

### 未做

- **侧边栏 → 插件 顶部一大块区域**：没定位到。探针里该页面顶部只有两张 `lc-card`（318×251，带边框圆角，属于应覆盖的子界面）。
- **AccountMenu 仍不透明**：仍未查明。它打开时是透明的、有文字、`position: fixed`、在 `body.children` 里，按 `paintLooseSurfaces` 的判据应当被标记，实际没有。

## 0.36.1

回退 0.37.0 / 0.38.0 的全部改动，只保留设置页覆盖的那一半。

### 去掉的（就是回退掉的部分）

- **MutationObserver + 60ms 防抖**（0.37.0）——它监听 `attributes`，而扫描自己就在写 `style` 和 `data-easy-*`，观察到了自己的写入，无限自我触发。屏幕上表现为疯狂闪烁。
- **expando 记账 + 零写入保护**（0.38.0）——是为了压制上面那个循环才加的，循环本身没了就不需要。
- **300ms 浮层专门轮询**（0.38.0）——同上。

回到 0.36.0 的单一定时器（1200ms），它从来没有闪过。

### 保留的（设置页覆盖）

**面板本身不透明，往后面叠色是看不见的**——这是「设置页没变化」的真正原因。实测设置面板 `AnXs9G_panel` 是 `alpha=1.00`、824×702。

所以 `dialSurface()` 保留：把面板**自己的颜色**按目标 alpha 重新表达（`color-mix` 包住 computed 值，不解析颜色字符串，因为这个 build 有的报 `color(srgb …)` 有的报 `rgba(…)`）。源色只取第一遍的值——取当前值会在每轮扫描里再乘一次 alpha。

页内统一也保留：overlay 内所有不透明元素调到同一 alpha，否则整页是深浅不一的补丁。

### 实测（底板开启，uiAlpha 30%）

```
空闲 4 秒属性变更   0 次          ← 无闪烁
设置面板            color(srgb 0.1725 … / 0.45)
页内不透明残留      0
```

（另有两个元素看似不透明，实际是遮罩 `rgba(0,0,0,0.5)` 和头像 `rgba(255,255,255,0.08)`，属于检测正则没解析 `rgba()` 格式。）

### 未解决

账号菜单（左下角用户名点开，`i9XceG_list` 144×110）仍未覆盖。它打开时是透明的、有文字、`position: fixed`、就在 `body.children` 里，按判据应当被标记，实际没有。原因未查明。

### 断言

1422 条，0 失败。

## 0.36.0

按四条反馈修正着色范围。

### 1 · tab 内的子界面现在逐个覆盖

之前有一条「内部已有标记就跳过」的规则：父卡片被标记后，里面所有带边框/圆角的子卡片都被跳过。实测每个 tab 因此漏 3–11 个：

| tab | 有边框/圆角 | 修前漏 | 修后漏 |
|---|---|---|---|
| 对话 | 10 | 3 | **1**（`centerCol`，74% 外壳，正确排除） |
| 轨迹 | 10 | 3 | **1** |
| 上下文 | 35 | 10 | **1** |
| 编队 | 56 | 11 | **1** |

规则去掉了，每个满足「边框 > 0 或 圆角 ≥ 16px」的表面各自上色。

### 2 · 插件整页不再覆盖

删掉了 `paintPluginPage()`。实测：插件页内容根 `lc-ov-page` 现在**透明且未标记**，内部 29 个带边框/圆角的子界面有 28 个已标记。

### 3 · 设置页 +15%

账号/系统设置页实测是 `AnXs9G_overlay`：`position: fixed`、`z-index: 1000`、100% 视口、透明、`body > div > .overlay` —— **比 `body.children` 深一层**，原来的扫描看不到。

- 判据：`fixed` + 面积 ≥ 85% + 自身透明 + 有文字 → 视为设置类浮层，加 `设定值 + 15`
- 扫描改为走 `body` 下**两层**
- 另两个 100% 的 fixed 盒子（z=25、z=-1）没有文字，被文字闸挡掉

实测：

| 界面不透明度 | 设置页 | 普通组件 |
|---|---|---|
| 30% | **0.45** | 0.3 |
| 0% | **0.15** | 0 |

### 4 · 插件入口行保持透明

`wtg9ga_panelEntry` 是 `border-radius: 12px` + `border-width: 0`，本来就不满足判据，未受影响。

### 验证

- 离线契约 1420 条断言，0 失败。
- 四条变异全部被拦：恢复后代跳过、设置页丢掉 +15、只走 body 一层、给插件页根加底。

## 0.35.0

给「界面不透明度」补三条判据，把底板清空规则误伤掉的卡片、弹层、插件页和 tab 内容重新填回底色。

### 误伤范围（实测）

底板开启 + uiAlpha 30% 时，清空规则 `frame *` 打透了 15 个元素：5 个大块容器（21–74%，让路是对的）+ 10 个组件（输入框卡片、新会话按钮、三张余额卡、三个徽章、选中会话行）。另外还打透了两类界面：

| 界面 | 内容容器 | 圆角 | 边框 | 清空前 | 清空后 |
|---|---|---|---|---|---|
| 上下文 tab | `lc-card lc-cmd-card` | 10px | 0.8px | 有底 | 透明 |
| 编队 tab | `lc-card lc-pulse-events` | 10px | 0.8px | 有底 | 透明 |
| 轨迹 tab | `eciBTa_root` | 0 | 0 | 有底 | 透明 |
| `/co` 弹层 | `_4xPJAW_surface` | 16px | 0 | 透明 | 透明 |

### 三条判据

**A · 组件与卡片**（frame 内）
```
border-width > 0                                   ← 不限面积
或 (border-radius ≥ 16px 且 面积 < 30%)
且 内部没有已标记的后代
```
- 边框分支**不限面积**：`lc-card` 占到 52–57%，但它确实是张卡
- 圆角分支要限面积：外壳列也有 16px 圆角，但占 74%
- 按面积**升序**标记，子先于父；父看到内部已有标记就跳过 —— 一套嵌套只上一层色，不会叠暗

**B · 插件整页**
`frame` 内没有 `[data-composer-input]` → 给内容根加底。实测：插件页只有 `O0EOaW`/`dqzJAG`，对话页有 `GRgSLq` 输入框。

**B' · 带 view area 的 tab**
`_viewArea` 出现即非对话 tab（实测只在轨迹 tab 有），给它的直接子元素加底。

### 位置与定时器

整个表面着色块**移到了 `applyUiAlpha()` 之前**。0.33.0/0.34.0 把它放在调用者之后，`const` 还在 TDZ 时第一次调用就抛错 —— 0.34.0 因此整场零标记。现在另有独立定时器（1200ms、单例、try/catch），插件面板挂载/卸载不需要谁通知。

### 验证

- 离线契约 1417 条断言，0 失败。
- 五条变异全部被拦：边框分支被面积限制、候选反序（父先标记）、composer 判据取反、B' 用错容器、定时器消失。
- 真机（底板开启 + uiAlpha 30%）：
  - 对话页标记 24 处，含新会话按钮、三张余额卡、新版本标记、记忆徽章、输入框卡片
  - `/co` 弹层 `marked=on`、`bg=color(srgb … / 0.3)`；继续输入到 `/context` 仍保持标记（同一元素更新内容，不是重建）
  - 上下文 / 编队 / 轨迹三个 tab 的内容容器都被标记
  - 对话区、侧栏列表行（35 个，r=12 bd=0）、顶部栏全部保持透明

### 已知行为

标记是持久的，元素在切换 tab 后若变成 0×0，标记仍在（不可见所以无影响），切回即恢复。侧栏底部容器 `wtg9ga_footArea` 有边框，靠「内部已有标记」被跳过；如果它的三张余额卡没能渲染，它会自己补上底。

## 0.33.0

「界面不透明度」现在也管得住挂在 `body` 下的浮层——插件面板、悬浮小组件这类。

### 之前管不到什么

样式表只能作用于外壳 frame 及其后代：给 frame 上色、把 frame 内的后代清空让路。**任何挂载在 `body` 下的东西都在范围外**，而多数插件正是那么渲染的。

真机测量（壁纸开启、uiAlpha=30%）：

```
dshwv-root   position: fixed   z-index: 9999
             background-color: rgba(0,0,0,0)
             parent: BODY
```

这类容器的文字直接浮在壁纸上。全页扫描确认这是唯一的一类：原生界面、插件市场、WorkBuddy、记忆库、上下文洞察、`/` 命令菜单，文字背后的覆盖率都在 60% 以上。

### 做法

CSS 问不出「这个元素背后有没有东西」，所以改成运行时问。`paintLooseSurfaces()` 遍历 `body.children`，只标记同时满足以下条件的层：

- `position` 是 `fixed` 或 `absolute`
- 尺寸至少 120×60
- **自身**既无背景色也无背景图
- 里面确实有文字（≥4 字符）
- 不是插件自己的层（`id` 以 `easy-` 开头）

标记后直接写内联 `background-color: color-mix(… var(--easy-ui-a) …, transparent) !important`。关闭设置或 100% 时逐个 `removeProperty` 撤回。

### 两个实测发现

1. **不能看祖先链**。第一版要求「祖先也没有背景」，结果一个都没标上——`html` 带着浏览器的默认不透明背景，这个条件永远为假。真正决定可读性的是这一层自己画不画。
2. **class 选择器赢不了**。第一版用 `[data-easy-surface] { … !important }`，实测连 `rgb(255,0,0) !important` 都被插件的 `#id` 规则压掉。内联 `!important` 是唯一能赢的层级，所以改成内联写入。

### 验证

- 离线契约 1413 条断言，0 失败。
- 三条变异全部被拦：tick 不再扫描、不判断是否已绘制、关闭时不撤回。
- 真机：

```
uiAlpha 30%   dshwv-root  attr=on   bg=color(srgb 0.082 0.082 0.090 / 0.3)
uiAlpha 100%  dshwv-root  attr=-    bg=rgba(0, 0, 0, 0)
```

## 0.32.0

新增开关「忽略系统减动效」，让用户决定思考行的扫光和小鲸鱼摆动要不要跟着系统的「减少动态效果」走。

### 位置

设置 → 简单风格 → 个性化 → 自定义思考 → 思考文案效果增强 下方。

```
忽略系统减动效
系统开启「减少动态效果」时，思考行的扫光与小鲸鱼摆动照常播放。关掉则尊重系统设置。
```

默认**开**。

### 为什么现在才加

0.29.0–0.31.0 的修复是硬编码生效的：只要系统要求减动效，插件就把扫光和鲸鱼重新打开。这对「我装这个插件就是要看效果」是合理的默认，但**关不掉**——所以它必须成为一个可见的开关。

### 顺带删掉一个会打架的旧迁移

0.17.1 删掉「始终播放状态动画」这一行之后，加过一段迁移：每次启动把存着的 `motion: false` 改写成 `true`，理由是「没有控件能让用户改回来」。

开关回来后，这段迁移就变成了敌人：用户关掉、重启、又被改回 `true`。第一次验证时正是这样——写入 `false` 后读回来仍是 `on`。**整段删除**，并补一条断言禁止它回来。

### 双向

开关不是一个「只在打开时加规则」的东西：恢复扫光写的是内联 `!important`，所以关掉时必须**把内联声明撤掉**，否则宿主仍然被压着。

- 打开：写内联 `!important`（宿主简写来自 `hostShorthandOnce()`）
- 关掉：`removeProperty` 交还宿主
- 鲸鱼**可见性**不受开关影响——`runningWhaleAnimated` 是空壳，still 必须始终显示；只有摆动跟随开关
- 系统要求减动效且开关关闭时，摆动停（纯 CSS 媒体查询）

### 验证

- 离线契约 1410 条断言，0 失败。
- 三条变异全部被拦：关掉时不撤销内联、写入不看开关、摆动不看开关。
- 真机（CDP 模拟 `reduce: true`）：

```
开关 ON    motion=on    sweep ANIM   whale ANIM   rotate -3.33 → -4.99 → -3.52 → 0.58
开关 OFF   motion=null  sweep none   whale none   rotate none → none → none → none
```

关掉后扫光和摆动都真的停了，鲸鱼图标仍在。

## 0.31.0

小鲸鱼能看到了，但不动。查下去发现两件事：我之前一直找错了节点，而且这个宿主根本没在动鲸鱼。

### 实测事实

```
runningWhaleAnimated
  innerHTML        = (空)
  background-image = none
  mask-image       = url(dsh-app://…/a…)
  → 只有遮罩、没有背景，什么都画不出来

runningWhaleStill
  innerHTML        = <path d="M8.844 13.742C8.967 12.328 …"/>
  animation        = none（两种偏好下都是）
```

**能画出鲸鱼的是 `runningWhaleStill` 里的 SVG path**，`runningWhaleAnimated` 是个空壳。0.30.0 让空壳显示、把真鲸鱼藏了 —— 方向反了。

而且两种偏好状态下 `animation` 都是 `none`：**这个宿主没有给鲸鱼加任何动画**。之前记忆里「原生鲸鱼本来就会摆动」，在这台机器的这一版上不成立。

### 改法

- **`runningWhaleStill` 在两种偏好下都强制可见**（`display: initial`），`runningWhaleAnimated` 隐藏。这对规则原先只写在减动效媒体块里，而且写反了；现在移到媒体块外，因为「哪个变体看得见」与系统偏好无关。
- **摆动由插件提供**，作用在 still 的 `svg` 上：`@keyframes easyWhaleSway`（±5°，低支点，2s 循环）。这一次有实测依据——宿主不动它，不是重复实现。

### 验证

- 离线契约 1408 条断言，0 失败。
- 三条变异全部被拦：still 不再强制可见、摆动挂到空壳上、恢复规则去掉开关门控。
- 真机（同一实例，CDP 模拟两种偏好）：

```
reduce=false   still 19×19  anim=easyWhaleSway   rotate 4.55 → 1.68 → -2.69 → -3.71
reduce=true    still 19×19  anim=easyWhaleSway   rotate 3.12 → 2.68 → -3.71 → -4.31
```

两种状态下鲸鱼都可见、都在摆。

### 附带修正

记录里「宿主自己会摆放鲸鱼」这条结论不成立：它是 `runningWhaleStill`（静态 SVG）+ 插件 `easyWhaleSway` 的组合。所以 0.27.0 删掉摆动是删错了依据，这次的摆动是有实测支撑的。

## 0.30.0

修复 0.29.0 之后「扫光回来了、小鲸鱼却完全看不见」。

### 原因

两个问题叠在一起：

1. **0.28.0 加过一条 `runningWhaleStill { display: none }`。** 宿主在减动效下本来是「藏动画鲸鱼、显示静态鲸鱼」，这条规则又把静态鲸鱼也藏了 —— 两个都没了。
2. **0.29.0 的运行时恢复要求「动画鲸鱼被藏 **且** 静态鲸鱼显示」才动手。** 当两个都被藏时，这个条件永远不成立，于是什么都不做，图标一直是空的。

第一条是我自己加的规则，第二条是我自己的判断条件。两者单独都不致命，叠在一起就是「完全看不到鲸鱼，也无从判断有没有摆动」。

### 改法

- 删掉 `runningWhaleStill { display: none }` 那条规则，媒体查询里只保留「把动画鲸鱼显示出来」。
- 恢复条件改成只看动画鲸鱼：**它是 `none` 就把它打开、同时关掉静态那只**，不再要求静态那只当前是显示的。

用 `display` 判断是安全的：自定义图案走的是 `visibility: hidden`，不会误触发。

### 验证

- 离线契约 1407 条断言，0 失败。
- 两条新守卫：`no rule hides the static whale`（按规则块而不是按行检查，跨行规则也能拦住）、`the whale restore keys on the animated variant alone`。
- 两条变异全部被拦：把静态鲸鱼的隐藏规则加回去、把恢复条件退回「要求静态那只显示」。
- 真机（窗口移到前台，`document.hidden=false`，否则 watch tick 会整体跳过）：

```
1 正常       animated block 18×18  |  still block 18×18
2 手动双藏   animated none  0×0    |  still none  0×0
3 两个 tick  animated block 18×18  |  still none  0×0     ← 恢复
```

## 0.29.0

扫光与鲸鱼的恢复方式改成**观察式**：不再预测宿主什么时候关掉它们，而是每个 watch tick 看一眼真实的行，只把确实关掉的那部分打开。

### 为什么改

0.28.0 用「在 `prefers-reduced-motion: reduce` 媒体查询里、按 `data-easy-ignore-motion` 门控」来恢复。探针里能跑，用户的实例里不跑——同一份代码、同一台机器，探针读到 `reduce: true` 且动画正常，用户重启后仍然既无扫光也无鲸鱼。

宿主关掉这三样东西的触发条件（系统偏好、DSH 构建、行自身状态）在插件这一侧读不准，继续猜只会再来一轮。所以改为不猜。

### 做法

`ensureRowMotion()` 挂在 `startThinkWatch()` 的 tick 上（`paintThinkCopy()` 之后），每次只做检查与被动的修复：

| 观察到的状态 | 动作 |
|---|---|
| `_decoration_` 的 `display` 是 `none` | 写回 `display: block` |
| `_sweep_` 的 `animationName` 是 `none` | 写回宿主自己的动画简写 |
| `_highlight` 的 `animationName` 是 `none` | 同上 |
| `runningWhaleAnimated` 是 `none` 且 `runningWhaleStill` 不是 | 两者互换 |

- 动画值来自 `hostShorthandOnce()`，即从**宿主自己的样式表**读回来的简写（`_0KdI3W_dsh-row-shimmer-sweep 1.5s linear infinite`），首次读到即缓存。
- 写入用内联 `!important`，因为宿主的抑制本身也是 `!important`。
- **宿主本来就正常时一行都不写**——这是它与 0.28.0 的关键区别，也是零误伤的前提。
- 鲸鱼部分只交换宿主自己的两个节点，`:not([data-easy-think="on"])` 的等价保护由「只在 animated 被藏、still 显示时才动」体现，自定义图案路径不受影响。

### 验证

- 离线契约 1405 条断言，0 失败。三条守卫生效：写入必须各自带计算值判断、动画必须走宿主简写变量、tick 必须调用。
- 三条变异全部被拦：无条件写入、改写字面量动画、从 tick 里删掉调用。
- 真机（同一实例，用 CDP 模拟媒体查询，不改系统设置）：

```
reduce=false        sweep[block|…shimmer-sweep|-]        ← 宿主正常，插件不写内联
强制 reduce=true    sweep[block|none|-]                  ← 宿主抑制生效
两个 tick 之后      sweep[block|…shimmer-sweep|
                         animation: 1.5s linear 0s infinite normal none running
                         _0KdI3W_dsh-row-shimmer-sweep !important;]
transform 连采五次  -42 → 30 → 103 → 182 → 182          ← 确实在扫
```

同一实例里 `reduce=false` 的那一行内联样式为空，证明它不会在宿主正常时误写。

## 0.28.0

让「始终播放状态动画」这个既有开关覆盖思考行的扫光与小鲸鱼摆动。

### 问题

系统开着「减少动态效果」时（Windows：辅助功能 → 视觉效果 → 动画效果 关闭），宿主会自己关掉三样东西：

```css
runningWhaleAnimated  → display: none    /* 动画鲸鱼换下 */
runningWhaleStill     → display: block   /* 静态鲸鱼顶替，所以「鲸鱼不动」 */
_decoration_          → display: none    /* 扫光层整个藏掉，所以「没有扫光」 */
._sweep_, ._highlight { animation: none }
```

这是宿主的既定行为，不是插件在搞破坏。0.27.0 把插件重复实现的鲸鱼摆动删掉之后，插件在这个场景下就完全交还宿主——于是减动效一开，思考行既不动也没有扫光。

### 改法

不重做效果，**把宿主自己那套重新打开**，并且只在减动效的媒体查询里、只在「始终播放状态动画」打开时生效：

```css
@media (prefers-reduced-motion: reduce) {
  body[data-easy-ignore-motion="on"] … [class*="_decoration"] { display: block }
  body[data-easy-ignore-motion="on"] … [class*="_sweep"]      { animation: var(--easy-host-sweep-anim) }
  body[data-easy-ignore-motion="on"] … [class*="_highlight"]  { animation: var(--easy-host-highlight-anim) }
  body[data-easy-ignore-motion="on"]:not([data-easy-think="on"]) … [class*="runningWhaleAnimated"] { display: block }
  body[data-easy-ignore-motion="on"]:not([data-easy-think="on"]) … [class*="runningWhaleStill"]    { display: none }
}
```

宿主的动画名是内容哈希（`_0KdI3W_dsh-row-shimmer-sweep`），源码里写不出来，所以新增 `hostAnimationShorthand()` 在运行时**从宿主自己的样式表里读回来**，发布为 `--easy-host-sweep-anim` / `--easy-host-highlight-anim`。读取时跳过 `@media (prefers-reduced-motion: reduce)` 那一组——那里正是要撤销的 `animation: none`；同时会递归进 `@layer` / `@supports`，因为高亮规则就藏在里面。

鲸鱼部分用的是宿主自己的 `runningWhaleAnimated` 节点，不是插件画的 SVG。`:not([data-easy-think="on"])` 保证「思考图案」自定义图标那条路径不受影响。

### 与系统设置的关系

开关打开 = 用户明确要求动画继续，这与它原本对状态小圆点的语义一致（decision C.9）。关掉这个开关，宿主该静止就静止，插件不加任何规则。

### 验证

- 离线契约 1402 条断言，0 失败。
- 四条变异全部被拦：给某条规则去掉门控、把扫光换成本地字面动画、读取器不再跳过抑制规则、把样式规则当成规则组。
- 真机实测（`prefers-reduced-motion: true`，「始终播放状态动画」开）：

```
--easy-host-sweep-anim : _0KdI3W_dsh-row-shimmer-sweep 1.5s linear infinite
runningWhaleAnimated   : display=block 18×18      runningWhaleStill: display=none
_decoration_           : display=block
_sweep_                : animation=_0KdI3W_dsh-row-shimmer-sweep  play=running
_highlight_            : animation=_0KdI3W_dsh-row-shimmer-highlight  play=running
transform 连采五次     : -115 → -36 → 42 → 121 → 182    ← 确实在扫
```

截图确认：文字压在壁纸视频上仍然清晰，文案与计时器连续无错位。

## 0.27.0

把思考区两样东西交还宿主：鲸鱼动画和扫光。两处都是插件**重复实现**了宿主已有的效果，导致「插件开着」与「插件关掉」观感不同。

### 删除「鲸鱼摆动」

宿主本来就有 `runningWhaleAnimated`（自带摆动）。插件此前做了三件事，等于把它换掉了：

```css
body:not([data-easy-think="on"]) … [class*="runningWhaleStill"]   { display: initial }
body:not([data-easy-think="on"]) … [class*="runningWhaleAnimated"] { display: none }
body[data-easy-whale-sway="on"] … [class*="runningWhaleStill"]    { animation: easyWhaleSway … }
```

藏掉宿主的动画鲸鱼、显示静态 SVG、再自己加一个摆动动画。现在整块删除，宿主自己的鲸鱼回来。

连带清理：`@keyframes easyWhaleSway`、sway 规则、reduced-motion 块、`WHALE_SWAY` 规格、`whaleSway` 默认值 / 归一化 / `data-easy-whale-sway` 发布项、设置页开关、相关断言。

### 修复：自定义文案没有扫光

宿主的扫光靠 `_decoration_` 层里的一份文字副本，由遮罩裁成光带扫过。插件的自定义文案规则是：

```css
body[data-easy-think-copy="on"] … [class*="runningText"] > * { display: none }
```

`runningText > *` 同时命中 `_content_`（普通层）**和 `_decoration_`（扫光层）**——副本被隐藏，光带就没有内容可扫。这就是自定义文案下「扫光失效」的确切原因。

改为只隐藏普通层，并让扫光层画自定义文案：

```css
/* 只藏普通层 */
body[data-easy-think-copy="on"] … runningText > [class*="_content"]:not([class*="_highlight"]) { display: none }

/* 扫光层保留：隐去宿主原文，改画自定义文案 + 计时器 */
body[data-easy-think-copy="on"] … [class*="_decoration"] [class*="_text"] { visibility: hidden }
body[data-easy-think-copy="on"] … [class*="_decoration"] [class*="_text"]::before {
  content: var(--easy-copy) var(--easy-clock);
  visibility: visible;
}
```

宿主自己的遮罩、自己 1.5s 的 sweep/highlight 动画、自己的配色照常工作——插件只提供文字，不重做效果。

### 验证

- 离线契约 1399 条断言，0 失败。
- 四条变异全部被拦：规则退回 `> *`、扫光层不画自定义文案、扫光层文案仍不可见、宿主鲸鱼被重新隐藏。
- 真机实测（`prefers-reduced-motion: false`，自定义文案「岁月迢迢，便携思维长剑破题」）：
  - `runningWhaleAnimated` `display=block` `18×18`，插件静态 SVG `display=none` —— 鲸鱼回到宿主。
  - `_decoration_` `display=block` `310×26`、`_sweep_` `mask=yes` `animation=…shimmer-sweep 1.5s`、`animation-play-state=running`；连采五次 transform 依次为 −289 → −176 → −100 → +25 → +125，确实在扫。
  - 扫光层 `_text_::before` 内容为「岁月迢迢，便携思维长剑破题，用时 1秒 ⋯」，`visibility=visible`、`font-size=16px`，与普通层一致；渲染截图确认文案与计时器连续、无错位。

## 0.26.0

三处修复：新建轮播列表立即播放、删除「扫光」、让「思考文案效果增强 → 关闭」真正回到原生。三项互相独立，可按小节单独回退。

### 壁纸 · 轮播

- 新建轮播列表后**立即播放该列表的第一张**。此前 `editRotations` 只把新列表记为「当前列表」，壁纸配置（`easy-wallpaper`）仍指向旧列表和旧画面，所以按下「保存」后屏幕要等到下一次轮播才变——最长要等一个轮播间隔。现在同一次点击会一并改写壁纸配置：切换列表、打开壁纸开关、跳到该列表的第一项。
- 第一项用 `resolveRotation()` 解析，与运行时的 `configOf()` 同源，因此「第一张」就是运行时真正会播的那一张。
- 列表为空时不改当前画面（新建时列表不允许为空，这条是兜底）。

### 个性化 · 思考文案效果增强

- **删除「扫光」整项**：带宽（宽/中/窄）、扫光颜色（淡金/金/浅青）、周期滑块全部移除，连同 `COPY_FX_BANDS` / `COPY_FX_COLORS` / `COPY_FX_SPEED_*` 三张表、对应 CSS 与 `data-easy-copy-band` / `data-easy-copy-color` / `--easy-copy-fx-duration` 三个发布项。
- 保留三种字形方案：关闭 / 提亮 / 提亮加粗 / 提亮描边。它们改的是颜色、字重、描边——宿主自己做不了的部分。
- 已存的 `copyFxBand` / `copyFxSpeed` / `copyFxColor` 不再被读取，会在下次写入记录时自然消失，不影响行为。

### 修复：选择「关闭」后文案仍未回到原生

根因是**一组没有门控的几何规则**（原 `body:not([data-easy-think="on"]) … runningContent` 与两条裸 `[data-chat-running] …`）。它们本是为「自定义长文案不要把行撑宽」而存在，却也作用在宿主自己的文案上。

实测（插件开启、所有开关关闭 vs 移除插件样式表）：

| 属性 | 原生 | 修复前 | 修复后 |
|---|---|---|---|
| `white-space` | `normal` | `nowrap` | `normal` ✓ |
| `overflow` | `visible` | `hidden` | `visible` ✓ |
| `text-overflow` | `clip` | `ellipsis` | `clip` ✓ |
| `runningContent` `max-height` | `none` | `32px` | `none` ✓ |
| `runningContent` `overflow` | `visible` | `hidden` | `visible` ✓ |

颜色、字重、字号、行高、字间距、描边、阴影本来就一致——这五项是全部差异。

改法：整组规则收进 `body[data-easy-think-copy="on"]`。只有配置了自定义文案时才需要它们；用的是宿主自己的文案时完全交还宿主。

### 验证

- 离线契约 1405 条断言，0 失败。
- 三条新增/改写的断言各做反向变异，六条变异全部被拦（含一条「只查导出、不查源码」的漏洞，已补）。
- 真机实测：插件开启且全部开关关闭时，运行态文案的五项几何属性与移除插件样式表后**逐项相等**；`body` 上无 `data-easy-copy-band` / `data-easy-copy-color`，样式表内无对应选择器。

## 0.25.0

六项设置调整：两处透明度默认值归零、删掉一项难以理解的滑杆、新增两个布局滑杆，并把「留白高度」的范围放开。每项改动互相独立，可按小节单独回退。

### 全局布局

- 新增「对话高度」（0–1000px，每 10px 一档，默认 0）：对话文本区与输入框之间的留白。它与「消息自动贴底」同时生效——贴底会把输入框上方正好留出这段距离；空白会话的居中布局不受影响。行位于「留白高度」之上。
- 新增「界面不透明度」（0–100%，5% 一档，默认 30%）：界面外框底色的不透明比例，也就是界面之下有多少东西透出来。放在「留白高度」之下。0% 时外框完全透明，壁纸或风格包底板原样透出；100% 时界面不透明并挡住壁纸，等同于关掉这一项。
- 修复「界面不透明度」滑杆在壁纸开启或使用风格包底板时拖动无变化：壁纸样式表的让路规则改为只在低于 100% 时生效且不再清掉外框着色与标题栏带；底板层移到界面之下，无壁纸时只要底板存在，界面内部表面也会按界面不透明度让路；100% 时原生不透明界面完整挡住壁纸与底板。
- 「留白高度」范围由 0–240px（4px 一档）放开到 0–1000px（10px 一档）。语义不变，仍是贴底时最新消息与底边之间的空白。

### 壁纸

- 「壁纸外观 → 暗化」默认值由 30% 改为 0%：新装用户的壁纸不再默认蒙一层黑色遮罩。已有设置里保存过的数值不受影响。

### 风格包

- 清宵「底纹不透明度」与赛博朋克「底板不透明度」默认值由 30% 改为 0%：默认不画底纹/底板，壁纸和原生背景原样可见；拖到 100% 仍是原来的不透明效果。

### 个性化

- 删除「浮层卡片可见度」滑杆及其五档节点。它作用于本插件自己的浮层卡片，与界面整体透明度没有关系，语义长期被误解；需要调整界面通透程度时请用「全局布局 → 界面不透明度」。

### 测试

- 新增 `scripts/probe-ui-layout.mjs`：在无头浏览器里搭出宿主真实的 frame 与输入座结构，实测外框着色比例、对话高度边距、留白高度变量与 100% 时的门开关。
- 新增 `scripts/mutate-0250.mjs`（11 条变异）：逐条回退本版六个决定，确认断言能拦下。变异脚本新增锚点歧义检测，锚点命中多处时直接判死，不再静默改错位置。
- 新增 `scripts/probe-ui-cascade.mjs`（真实 Edge 无头里依次加载宿主布局规则、中心样式表与壁纸样式表）：实测 0/30/100 下外框、标题栏带与内部表面的计算透明度，以及底板层的 `z-index` 与让路规则；修复前快照上 9 项失败，修复后全绿。
- 新增 `scripts/mutate-0251.mjs`（8 条变异）：逐条回退界面不透明度修复的每一处（外框回清除列表、`::before` 被清、兜底回 100%、门丢失、底板回 `z-index: 0`、让路规则丢门/丢豁免/清外框），确认断言能拦下。
- 断言总数 1401 → 1407。

## 0.24.2

壁纸视频在关闭自动轮播后播完一遍就停住的问题，以及设置页与对话界面的持续卡顿。

本版三项性能修复彼此独立，可按小节单独回退。

### 壁纸

- 视频是否循环不再只看推进方式，还看自动轮播开关：选过「播完就换」又把自动轮播关掉时，画面没有下一张可换，此前会在播完一遍后停在最后一帧，看起来像卡住或自动暂停。现在这种组合会一直循环播放。
- 切换自动轮播开关会立即作用到正在播放的视频，无需重新选择壁纸。
- 兜底：视频确实播完而没有任何后继画面时，从头重播，而不是把最后一帧留在屏幕上。
- 「轮播已关闭」的摘要在这一步显示「单张循环」而不是「播完就换」，与画面实际行为一致。

### 对话界面（A：流式输出热路径）

- 宿主每次输出一个字都会触发一次全文档观察回调，此前每一帧都要重新查找运行中的那一行、重读三份存储并把整段文案重绘一遍。现在一个绘制帧内只查找一次行与文案节点，并对缓存节点做存活与标记校验，宿主换行后立即失效。
- 读取思考图案、思考文案与个性化记录改为带失效的缓存：写入、删除、其他窗口改动与窗口重新获得焦点时自动失效，跨窗口同步行为不变。
- 重绘前先比较绘制签名（节点、文本、文案序号、缓存版本、图案版本、门标记与切分位置），签名未变则整帧跳过；宿主重建标签但文本相同的情况也能识别，不会漏出原生文案。

### 设置页（B：周期采样）

- 思考诊断不再每 10 秒读取一次计算样式与布局盒：删除了每次采样里的 `getComputedStyle` 与 `getBoundingClientRect`，只保留运行行出现时的一次采样与手动触发。
- 观察循环由 500ms 改为 1000ms，页面隐藏时直接跳过；删除了计数器式的周期快照。

### 设置页（C：拖动滑杆）

- 拖动滑杆不再每个 `input` 事件写一次存储并重渲染整页。拖动期间值先进入内存草稿，按帧合并后只写一次样式与读数；松手、键盘结束、窗口失焦、切换标签页或离开分页时提交一次。
- 提交后的重渲染由配置订阅驱动，去掉了每次事件额外的状态自增。开关、下拉与数字输入仍为立即写入。

### 测试

- 新增读缓存、帧内节点记忆、绘制签名、草稿提交与周期采样移除的断言，并把三条 0.24.2 修复的运行时行为直接驱动一遍。
- 新增变异测试 `scripts/mutate-0243.mjs`，逐条破坏上述修复并确认套件能拦下。
- 新增对应静态断言与探针用例。

### 风格包重载（P1 底板归属 / P2 挂载代际 / P3 泄漏收口）

- 切换到另一个风格包、或让同一个风格包重新加载时，上一块全屏底板有可能不被回收，每重载一次就多留一层。这些层都是铺满窗口的深色渐变，叠得越多界面越暗；它们还各自带着观察器与定时器，所以界面也会越用越卡。
- 底板层改为带归属的单实例：后创建的包句柄拿到的是同一个节点，旧句柄既不再往上绘制，也不会把别人正在用的层删掉。
- 卸载统一清空所有底板层，不论它们是被谁创建的。
- 安装流程加入代际号：一次安装如果在等待风格包加载的途中被新的安装顶替，就自行退出；已经执行过的挂载、事件与定时器会一并撤销。
- 激活时对结构性节点（底板、赛博朋克 HUD 与胶囊、动态壁纸层）与风格包样式做一次去重，同一个 id 只保留第一个。
- 赛博朋克 HUD 改为复用按 id 找到的既有节点，不再叠加。
- 风格包句柄销毁时清空广播监听表，被拆掉的包不会再收到消息。
- 新增浏览器级探针 `scripts/probe-remount.mjs`：在真实 Edge 无头环境里驱动「迟到的安装」与「两次重叠的重新加载」，断言页面上始终只有一层底板，收尾后一层不剩。

## 0.24.1

设置界面的可用性与无障碍修正。

- 页签条成为标准的 WAI-ARIA tabs：每个页签有独立 id，面板用 `aria-labelledby` 指回自己的页签；Tab 只落在当前页签上，左右方向键、Home、End 可切换并移动焦点。
- 键盘焦点重新可见：所有可聚焦控件补上 `:focus-visible` 焦点环，鼠标点击不残留边框。
- 搜索时页签条不再看似可点：整条标记 `aria-disabled` 并停用指针事件，搜索态下页签不进入 Tab 顺序。
- 设置页页脚改为面向用户的说明，不再暴露 localStorage 键名等实现细节。
- 副标题与「全部重置」的确认文案由「四个分页签」更正为「五个分页签」，与实际页签数量一致。
- 风格包加载失败时卡片与面板只显示固定提示，原始错误改写入控制台，不再拼进界面。
- 移除已无用的占位页签圆点样式与 `pending` 分支。
- 名称排序不再硬编码 `zh` 区域，改用宿主默认区域。
- 全量界面文案迁移到宿主 locale 服务仍列为后续版本项；本版先修正可见文案本身。

## 0.24.0

首个公开发布版本，面向 GitHub 与 DSH 插件市场整理。

- 新增 `engines.dsh` 兼容性声明与完整发布元数据；`assets/icon.png` 作为插件市场图标。
- 赛博朋克风格包的 MiSans 字体改为默认关闭，开启后才从 jsDelivr 加载，关闭即移除。
- 设置页页脚与思考诊断中的插件版本改由宿主从 `package.json` 读取，不再硬编码。
- 加固动态壁纸 Web 工程路由：解析真实路径并在允许目录内校验，阻止符号链接越界；媒体与缩略图响应补充 `nosniff` 与同源资源策略响应头。
- 重写公开 README 与本地化说明；开发契约迁移到 DEVELOPMENT.md。
- 扩展自动化测试：发布元数据、字体开关行为、系统插件版本、壁纸路由边界与响应头、自启快捷方式清理变异测试。
- 保持包名 `dsh-easy-style`、插件 id `ui-easy-style`、存储键与状态文件格式不变。

## 0.23.0

- 开机自启动开关改为扫描启动文件夹中属于 DSH 的 `.lnk`，关闭时真正删除并复核；新增「清理启动项」与启动时自愈；创建快捷方式后校验目标路径。

## 0.22.0

- 浮层卡片可见度滑杆与五档节点，壁纸下卡片保持可读。

## 0.21.0

- 调整扫光颜色，提高可辨识度。

## 0.20.0 – 0.17.0

- 扫光带宽与周期可调；效果增强改为字形方案并与可读性增强叠加。

## 0.16.0 – 0.15.0

- 拆分为宿主与风格包两半；修复思考图案、贴底、留白、长文案截断与闪回等显示问题，加入状态诊断与快照工具。

## 0.14.0 及更早

- 建立清宵风格包、主题中心、分栏缩放、动态壁纸与个性化功能；详细历史保留在 Git 提交记录中。
