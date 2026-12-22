# 简单风格 · dsh-easy-style

多风格主题框架，用于 DeepSeek Harness 的 Web UI。

这个插件的核心不是「一套皮肤」，而是**把与风格无关的能力做一次，风格包只负责外观**。
以后加新风格时，你不需要再写一遍缩放、缩放提示、设置页、开机自启——只写一个样式包。

界面在 **设置 → 简单风格**。

## 为什么这样分层

原来的 `dsh-qingxiao-style` 把两件事混在一个 145 KB 的文件里：

- **与风格无关**：全局缩放、分栏缩放、Ctrl+滚轮手势、缩放提示、消息贴底、生成状态、
  设置页骨架、开机自启、窗口最大化、性能与无障碍护栏。
- **与风格有关**：青玉配色、云气、剑气、动效、标签页标题接管。

前者加一个风格就要抄一遍，后者才是真正需要每个风格各写一份的东西。所以拆成：

```
自动重启后仍然生效的 profile 里只有一行：
  ui-easy-style → dsh-easy-style

lib/client.js            主题中心（hub）——所有与风格无关的能力
lib/client.qingxiao.js   清宵样式包（pack）——只放风格
lib/client.cyberpunk.js  赛博朋克样式包（pack）——只放风格
```

拆开之后有一条纪律：**凡是「宿主是什么状态」，归中心；凡是「长什么样」，归风格。**
`body.easy-working` 就是这条线的例子——先写在样式包里，后来上收到中心，
因为「是否正在生成」和清宵没有关系。

## 归主题中心的功能

这些**换风格不会变**，只在中心里实现一次：

| 能力 | 说明 |
|---|---|
| 全局统一缩放 | 一次把 5 个分栏调到同一比例 |
| 分栏缩放 | 左/右侧栏、对话区、设置页、账号菜单各自独立（80–200%，5% 一档） |
| Ctrl + 滚轮 | 在左栏 / 右栏 / 对话区上直接缩放，手势按 100 单位累积，触控板与鼠标都顺手 |
| 缩放提示 | 三处极简气泡（左栏 / 右栏 / 对话区），同 Chrome 的缩放提示；一个开关统一控制，大小与停留时长共用，字号随当前缩放同步变化 |
| 消息自动贴底 | 工作步骤收起后把对话拉回底部；向上翻历史时不打断 |
| 对话高度 | 对话文本区与输入框之间的留白（0–1000px，10px 一档，默认 0）；计入滚动高度，因此与贴底同时生效 |
| 留白高度 | 贴底时最新消息与底边之间的空白（0–1000px，10px 一档，默认 0）；关掉贴底时置灰 |
| 界面不透明度 | 外框底色的透明比例（0–100%，5% 一档，默认 15%）；0% 时壁纸原样透出，100% 时挡住壁纸 |
| 生成状态 | 轮询 pending 节点，统一写入 `body.easy-working`，样式包用 `api.working()` 读 |
| 开机自启 | 在启动文件夹放一个快捷方式，不写注册表 |
| 启动后最大化 | 宿主端在启动后调用一次窗口最大化 |
| 设置页骨架 | 标题、搜索、计数、恢复默认、分组折叠 |
| 共享配色契约 | `--easy-*` 一整套变量，样式包覆盖取值即可 |
| 性能与无障碍 | 小屏与「减弱动态效果」下统一关闭装饰层 |

其中**生成状态**是最容易写错的一个：它属于宿主状态，不属于任何风格。
放在样式包里，每加一个风格都要重抄一遍 450ms 轮询；放在中心，样式包只需决定
「正在生成」长什么样。

## 缩放是怎么生效的

五档缩放分成两类实现，两类的失效方式完全不同：

| 档位 | 实现 | 失效时会怎样 |
|---|---|---|
| 左侧边栏 / 对话区 / 设置页 | CSS 变量 → 一条 `zoom: var(--easy-zoom-*)` 规则 | 变量没送到，缩放**完全不动** |
| 右侧边栏 / 账号菜单 | JS 直接写 `element.style.zoom` | 元素重建后丢失，需要重新写 |

因此有两条必须守住的不变式：

**一、变量要写在它被声明的那个元素上。** 自定义属性在**声明处**求值。骨架声明在
`body`，所以 `applyZoom()` 必须写到 `body`；写到 `html` 时，`body` 自己的声明会把继承值
盖掉，三个分栏会停在 100%——源码看起来完全正确，只有真跑起来才知道。这一条确实坏过，
是把骨架从 `:root` 移到 `body` 时漏改写入端的后果。

**二、轨道加宽必须是无状态的。** 放大侧栏时会把 `grid-template-columns` 的轨道同步
加宽，否则内容被压到 `1/倍数`。实现只读 shell 自己的内联模板、只发布一个 CSS 变量
（`--easy-sidebar-track`），**从不回写 `frame.style`**——正因为不回写，重复同步多少次结果
都一样，撤掉变量就回到 shell 的原宽。谁要是改成「把结果写回内联模板再读」，就会变成
每次累乘（240 → 360 → 540）且回不到 100%，检查里的重复同步断言就是为了挡这个。

顺带一条：边框拖拽手柄的位置由 shell 按自己的宽度摆，所以缩放**缩小**时手柄也要跟着
内移，否则 80% 下你会抓在离分隔线 56px 的空白处。

这两条都由运行时探针守着，见下面的「验收」。

## 「默认」状态

风格列表的第一项是 **默认**。选中它时不加载任何风格包，页面上只剩中心自己的
全局层。

它有两个用处：一是**调全局功能时排除样式包干扰**，二是**出错时能分清是谁的问题**——
切到默认还是坏，就是中心的问题；切过去就好了，就是样式包的问题。

**它套用的是 DSH 自己的外观，不是一套手写的中性色。** 中心骨架的每个默认值都先取宿主
的语义 token（`--dsw-alias-bg-layer-2`、`--dsw-alias-label-primary`、`--dsw-font-family`…），
拿不到才用字面兜底。所以浅色主题、你自己设的字体、强调色都会跟着走——默认就是
"暂时没有风格"，不是"变成另一套皮肤"。`npm run check` 会验证这些宿主 token 名在本机
DSH 构建里真实存在；拼错一个会让 `var()` 静默回落，这个 bug 就回来了。

卡片本身只留名字和一行状态，说明文字在悬停提示里——它是一张"关掉风格"的开关，
不需要一段设定文字。

## 归样式包的功能

清宵样式包（`lib/client.qingxiao.js`）里只有风格：23 个开关、1 个滑杆、2 个文本框：

| 分组 | 开关 |
|---|---|
| 底座层 | 标题宋体、锁定墨色、宣纸底纹、滚动条与选区、玉色焦点环；滑杆：底纹不透明度（默认 0%） |
| 叠层与氛围 | 剑气横扫、标题微光、Logo 月相 |
| 左侧栏 | 剑穗配色、选中会话强化、剑光锁定 |
| 对话区 | 输入框（砚台）、主按钮呼吸、运功态 HUD、剑气条、空状态诗句、代码卷轴、剑令目标栏、出剑提示（默认关） |
| 通知与弹窗 | 通知与 Toast、错误告警、确认弹窗 |
| 任务栏标签页 | 标签页标题；文本框：标签页标题文字、生成中标签文字 |

> v0.5.1 移除了三项：**剑刃切角**（全局 `clip-path` 斜切）、**浮层 HUD** 整组（状态标语、
> 清宵箴言、时辰读数）与**标签页图标**。前两项是叠加在内容之上的装饰，第三项会把浏览器
> 标签页图标整个换掉；都撤掉之后，这一层只留下确实会改变「看起来是什么风格」的部分。
>
> v0.5.5 又移除了**入境转场**，并把「动效与标签页」改组为「任务栏标签页」。那 1.8 秒的
> 全屏遮罩（墨滴扩散 → 剑光划过 → 「清宵」浮现）只在页面加载时出现一次，之后再不参与
> 任何交互；它换来的代价是每次开新标签页都要等它放完才能看清界面。撤掉之后，这一组
> 只剩标签页标题一件事。

### 赛博朋克（`lib/client.cyberpunk.js`）

v0.6.0 加入的第二个风格包，从独立的 `dsh-cyberpunk-style` 插件移植而来
（底板相关修复见 v0.6.2，卡片标识见 v0.6.3）：
**31 个开关、1 个滑杆、2 个文本框**：

| 分组 | 开关 |
|---|---|
| 底座层 | MiSans 字体、锁定墨色、滚动条与选区、夜之城底板、焦点环；滑杆：底板不透明度（默认 0%） |
| 叠层与氛围 | 警示条纹、标题辉光、Logo 故障抖动 |
| 左侧栏 | 会话稀有度配色、选中会话强化、Kiroshi 悬停 |
| 对话区 | 输入框、主按钮脉冲、生成态 HUD、体力条、空状态风味文本、代码块造型、目标栏、发送键提示 |
| 通知与弹窗 | 通知与 Toast、错误告警、确认弹窗 |
| 任务栏标签页 | 标签页标题；文本框：标签页标题文字、生成中标签文字 |

六个分组与清宵同名同序，共 23 个开关（清宵也是 23）。0.36.18 删掉了八个只在赛博朋克
出现的开关（CRT 扫描线、全局切角、统计条、状态标语、夜之城 TIP、NC 时钟与数据流、
Relic 干扰、标签页图标），并把焦点环与发送键提示分别并入底座层与对话区——
原来那个「额外增强」组因此不再存在。开机转场、打字音效、消息与提示音 三项仍是「没搬」的：共享的 Web Audio 引擎不在这个包里，这里不播任何声音。

移植时**没有搬**的东西，以及为什么：

| 原插件的能力 | 处理 |
|---|---|
| 五个分栏缩放 + 全局统一缩放 | 中心已有，不重复 |
| 三块缩放读数牌（4 皮肤 / 3 内容 / 偏移） | 中心已有，不重复 |
| 消息自动贴底 | 中心的全局行为（`PIN_BOTTOM`）。包里再放一份会重复轮询 `_pending` |
| 开机自启、窗口最大化 | 中心的「系统优化」，走宿主端 HTTP 路由 |
| 主题配色令牌（170+ 个 `--dsw-*` 覆盖） | 原作者已自行移除；它和壁纸 / 配色插件抢同一批变量 |
| 右下角 DECK / SND 悬浮按钮 | 原作者已自行移除；功能都在设置页里 |

还有三处**相对原插件的有意偏离**，都是移植到包架构后被逼出来的：

1. **工作态改为读 `api.working()`**。中心独占 `_pending` 轮询并发布 `body.easy-working`，
   包里原来自带一个 450ms 轮询，两套一起跑会互相打架。
2. **暗色锁改为「借用不接管」**。原插件的 `syncDarkLock()` 在关闭开关时会把
   `color-scheme` 清空——DSH 只在 `theme/change` 时投影一次，清空等于删掉宿主配色，
   整个窗口会掉回浅色。移植版照清宵的做法把它放回去。
3. **切角不再只作用于按钮**（0.36.18 修正）。移植时切角挂在 `button` 上并排除设置页，
   但那条规则在 DSH 里**看不见**：宿主按钮是圆形／胶囊（发送键 32×32、`border-radius: 999px`），
   7px 的角切三角落在圆外——圆心到切角最近点约 17.7px，大于半径 16px，
   `border-radius` 早已把那一块裁掉了。现在一个开关管全界面，尺寸由 `--cp-cut` 派生：
   按钮 7px（**先 `border-radius: 2px` 方形化再切**，否则永远是切空气）、目标栏 7px、
   通知 8px、确认弹窗 8px、代码块 9px、设置面板 10px。设置台内部控件不切，
   按钮规则因此保留 `:not([data-shortcut-modal='settings'] button)` 例外。

另外两处**原插件的选择器在本构建里失效**，移植时换了挂点：

- `_detailsCol` 在整个 DSH 安装里不存在，HUD 瞄准括号改挂 `[class*='_rightbarCol']`。
- 原插件的「警示条纹」写在 `[class*='frame']::before` 上，会抢走宿主在 Windows 上的
  标题栏伪元素。改挂 `#root::before`，扫描线用 `#root::after`，两者不冲突——
  `scripts/probe-cyberpunk.mjs` 在真实引擎里量过这一条。

「锁定墨色」留在样式包里是有意的：它写死 `color-scheme: dark`，这是**清宵是墨色调**
这一风格主张的必然结果，不是一条全局偏好。一个浅色风格不该继承它。

但它是**借用，不是接管**：DSH 只在 `theme/change` 时把用户选的配色投影到
`html { color-scheme }` 和 `body[data-ds-dark-theme]` 上一次，之后不再补写。所以样式包
卸载时不能把这两个值「清空」——那等于删掉宿主自己的配色，整个窗口会掉回浅色，直到
下一次无关的重绘把它救回来。正确做法是把用户原本的配色**放回去**，也就是从主题服务
（`ctx.theme.getTheme().active.colorScheme`）读回真实快照；拿不到时退回挂载瞬间记下的值。
`scripts/probe-scheme.mjs` 守着这条：挂载→卸载之后，深色用户仍是深色，浅色用户仍是浅色。

### 0.36.18：两包对齐的两项

两项都**不新增开关**，21 / 31 / 6 / 7 的基线计数不变，`check.mjs` 只增行为断言。

**一、赛博朋克的选中行标题着色**

清宵的 `selectedInk` 会把选中行的 `_title` 压成玉色，赛博的 `selectedGlow` 只改行的底色与左边线，标题不动。补齐时没有照抄玉色，而是用这个包自己的语汇：品牌黄 `--easy-yellow` 作字色、Logo 抖动与 EXECUTE 提示同款的 1px 红青分离、Logo 同族的黄光（14px 收到 10px）。分离的透明度从这两处的 0.90 砍到 0.35——那两处只闪一瞬，这一处是常驻小字。

复用 `selectedGlow` 而不是新增开关：标题是「这一行被选中」的一部分，独立开关会允许只画半个状态。

规则**只认包本身，不带配色条件**。曾经挂在 `body[data-ds-dark-theme]` 上，结果是宿主处于浅色、用户又解锁了墨色锁时着色整个不出现，读起来像开关失效。调色板是这个包自己的主张——它自带墨色锁，用户主动解锁就是接受角色的颜色——所以条件是「包开启 + 开关打开」。代价写在明处：`#fce300` 在白底约 1.2:1，浅色下这行标题会偏淡，这是取舍不是疏漏。

清宵的 `selectedInk` 标题规则与它对齐：同样不带配色条件，同样复用本包开关。两个包的标题规则现在行为一致，断言也一致——每个逗号分支查包作用域、查开关门控，并**禁止**出现 `[data-ds-dark-theme]`。加回去任何一处，断言就会红。

**二、清宵的 `prefers-reduced-motion`**

清宵原先 0 条 `@media`，5 处 `infinite` 动画在用户开启系统「减弱动态效果」后照旧运行。中心那条共享护栏只认 `[data-easy-motion]` / `[data-easy-overlay]` **属性**，而伪元素扛不住属性，所以这条护栏必须包内自带。

它**不能**照抄赛博的 `animation-duration: 0.001s` 一刀切。清宵有三处装饰画在伪元素上，冻结态本身就是可见物：

| 动画 | 元素 | 冻结后会留下 | 处置 |
|---|---|---|---|
| `qxSweep` | `#root::before` | 窗口顶部常亮 2px 横线 | `display: none` |
| `qxQi` | `[data-composer-seat]::before` | 输入框上方常驻 108×2 光条 | `display: none` |
| `qxBladeHover` | 会话行 `:hover::after` | hover 时一层渐变蒙版 | `display: none` |
| `qxLogoBreath` | `logoRow` | 无（静态即正常 Logo） | `animation: none` |
| `qxBreath` | `_primary` | 无 | `animation: none` |
| `qxToastIn` | `_notice` / `_toast` | 无（去掉滑入） | `animation: none` |
| `qxSpin` | 生成态 spinner | 会读成「卡死」 | **保留** |

整块写在媒体查询里，所以系统未开启时连匹配都不参与，5 处动画与改动前逐字节同一套规则。断言同时守住两个方向：块内逐条处置正确，块外五条 `animation:` 仍在。

隐藏 `#root::before` 依赖一个外部前提——这个伪元素属于样式包。`check.mjs` 另有一条断言盯着中心与壁纸 chunk 都不定义它，将来谁占用就会被拦下。

**三、赛博的切角与发送键提示（同版修正）**

这两项此前在源码层面完全正确、在屏幕上完全看不见，是同一种故障：**规则命中了，但几何上不可能被看到**。

- **切角**挂在 `button` 上。宿主按钮是圆形／胶囊（发送键 32×32、`border-radius:999px`），7px 的切角三角整个落在圆外，`border-radius` 已先把它裁掉；判据是切角必须大于约 `0.586r` 才可见，对 r=16 要 9.4px 以上。现在由单个 `--cp-cut` 派生六个面：按钮（先方形化再切）、目标栏、通知、确认弹窗、代码块、设置面板。设置台内部控件不参与切割，按钮规则因此带 `:not([data-shortcut-modal='settings'] button)`。
- **发送键提示**原挂在按钮 `::after` 的 `bottom: calc(100% + 8px)`，正是宿主自带 tooltip（`side: top`、`delayMs: 500`）落下的位置：浮标淡入约 120ms 后就被 tooltip 盖住，看起来像没做。现在改到按钮**左侧**（`right: 48px; top: 50%`），并用 `:has(button[class*='_primary']:hover)` 把触发收窄到「悬停那颗按钮」，避免全应用所有 `_row` 都弹浮标。

两条都加了结构性断言：切角的三条规则必须选中有角的面且**不得**选中 `button`；浮标必须挂在含主按钮的 `_row` 上、**不得**使用 `bottom: 100%` 定位、且只在按钮自身 hover 时 `opacity: 1`。

**四、赛博朋克删掉八项开关（同版，用户要求）**

分两批移除 `chamfer`（全局切角）、`statsHud`（统计条）、`tips`（夜之城 TIP）、`clock`（NC 时钟与数据流）、`favicon`（标签页图标），以及随后追加的 `scan`（CRT 扫描线）、`chip`（状态标语）、`relic`（Relic 干扰）。31 → **23** 个开关，额外增强组 9 → 2（焦点环、发送键提示）。

删除范围包括 CSS、脚本节点、中心去重表与断言：切角六条规则与 `--cp-cut` 系列、统计条三条、HUD 两条、扫描线一条、chip 五条与 `cpChipIn`、relic 两条与 `cpRelic`、TIP 的 8 条文案与定时器、HUD 的定位与两个 interval、favicon 的 SVG、`flashChip` 与计时器、relic 的闪烁链，以及 `STRUCTURAL_IDS` 里的 `easy-cp-hud` / `easy-cp-chip`。

判断残留时只查包源码会漏掉中心侧，这一轮补了两条：一条盯包「不得再出现 `setAttribute("data-easy-fx")`」，一条盯中心「去重表不得再提名这两个 id」。`reduced-motion` 块里隐藏 chip 与 relic 的那一行同步删除。

**五、设置页外围遮罩（同版，两处上色 + 一处回染）**

设置弹窗 portal 到 `body`，由宿主自己的遮罩负责暗化。诊断先后显示 `overlay` 计算背景仍是 `color(srgb … / 0.15)`、`backdrop-filter` 已是 `none`；最终定位到两点：

- **回染来自插件自己**：`paintLooseSurfaces()` 的 `consider()` 把整屏固定的 `AnXs9G_overlay` 当成松面板，`markSurface()` 写了内联 `background-color … !important`。内联 `!important` 压过样式表的 `!important`，所以只改 CSS 永远赢不了。现在 `consider()` 先跳过自身匹配或包含弹窗的节点。
- **宿主遮罩子节点**：`overlay` 的直接子节点 `[aria-hidden='true']` 带 `background: var(--dsw-alias-bg-mask-1)`（暗色 `#00000080`）；`--dsw-mask-blur` 在宿主主题里就是 `none`。遮罩规则两支：overlay 自身、以及它的 `> [aria-hidden='true']` 子节点，只清 `background-color` / `background-image`。面板本体 `[data-shortcut-modal='settings']` 不在这两支里，保持宿主底色。

弹窗选择器只留一份：hub 级 `POPUP_HOST_MATCH`（`dialog`、`[role='dialog']`、`[role='alertdialog']`、`[aria-modal='true']`、`[aria-haspopup='dialog']`、`[popover]`、`[data-shortcut-modal]`），由它生成 `POPUP_HOST_EXEMPT` 给 frame 清空规则的 `:not(...)`，也是 `consider()` 的跳过清单。壁纸 chunk 因独立加载保留 `POPUP_MATCH` 副本，注释标明需与 hub 同步。早先误加的 `backdrop-filter` 声明已移除，注释同步改成实测结论。

### 0.36.21：P0 控件层（插件页开关可见度）

- **测量先行**：方案阶段猜测开关会被 `markSurface` 重染并加 12px 圆角；夹具基线证明并非如此。三类开关轨道 36–38×20–22，低于表面扫描器 `r.height < 24` 门槛；全框清底后轨道与子节点 thumb 为 `rgba(0,0,0,0)`，只有 WorkBuddy 的 `::after` 滑块保留白色。不要用「元素存在」代替 `getComputedStyle` 基线。
- **识别**：`CONTROL_SWITCH_MATCH = "[role='switch'], input[type='checkbox'] + span[class*='track']"`。前者覆盖宿主 primitives 的 `button[role=switch]`，后者覆盖 WorkBuddy/Trae 的 `span.sw-track` 与 Wallpaper Engine 的 `span.we-picker__switch-track`。`CONTROL_EXEMPT_MATCH` 排除弹窗与 `lc-`；`paintFrameComponents` 的控件分支在任何 `getComputedStyle`/几何读取之前完成入队，分片末尾写标记。
- **写入**：`markControlSwitch(el)` 给轨道写 `data-easy-control="switch"` 与内联 `background-color: var(--easy-ctl-fill) !important`；直接子元素写 `switch-thumb` 与 `var(--easy-ctl-thumb) !important`。伪元素 thumb 由 CSS `[data-easy-control="switch"]::after { background-color: var(--easy-ctl-thumb) !important }` 处理。`markSurface` 拒绝开关；`releaseSurfaces` 清控件标记和内联；`surfaceRecordsRelevant` 忽略控件自身的 style 变更，避免观察器自触发。`surfaces` 的 12px 圆角与 `surfaceTint` 不再碰控件。
- **令牌**：`--easy-ctl-fill` 底色 alpha 直接用 `--easy-ui-a`（关：`label-secondary`；开：`brand-primary`），状态由 `[aria-checked="true"]` 和 `input:checked + [data-easy-control="switch"]` 切换。`--easy-ctl-line/glow` 与开态 `--easy-ctl-thumb` 取 `--easy-ctl-ink-a`，由 `applyUiAlpha()` 写为 `min(96, round(uiAlpha × 2.8))%`（15→42、30→84、0→0）；未引入 boost 系数。方案 A：关态 `--easy-ctl-thumb` 为深墨 `#08101c`，alpha = `min(100%, ink × 1.9)`（15%→79.8%，30%→100%，0%→0），开态在 checked 规则覆写回 `label-primary` 42%；轨道填充不变。已注册进运行时变量白名单以便 token 卫生断言通过。
- **验证**：`node scripts/probe-controls.mjs`（可加 `--shot out.png` 出 15% 截图）测量 15/0/30/100、圆角、开/关色差、thumb alpha、发光、禁用 opacity、实时状态切换；`check.mjs` 1547 条全绿，M80–M94 逐条变红（M91 用整行引号锚点重跑为 M91c）。P1 的通用按钮/分段/筛选胶囊/表单控件尚未实现，不得在文档中写成已覆盖。

### 0.36.21：P1-1 控件层（插件页按钮 / 状态控件 / 字段）

- **作用域**：`paintFrameComponents` 新建 work 时记录 `pluginPage = frame.querySelector("[data-composer-input]") === null`；只有 `work.pluginPage === true` 才调用 `actionControlKind(el)`。聊天页（存在 `[data-composer-input]`）不标记任何 action/field；弹窗和 `lc-` 由 `CONTROL_EXEMPT_MATCH` 排除，开关先于 action、触发器（`aria-haspopup=dialog`）保持既有 `markTriggerSurface` 路径。全部在 `getComputedStyle` 之前判定并入队，时间片末尾统一写入。
- **分类器 `actionControlKind`**：
  - 字段：`input`（排除 button/submit/reset/checkbox/radio/range/color/file/hidden/image）/ `select` / `textarea` → `field`；被排除的 input 返回 `ghost`，防止落入通用表面。
  - 显式状态：`[aria-pressed]`、`[role=tab][aria-selected]`、`[role=radio|checkbox][aria-checked]` → `action-state`（true/false 都标记，由 CSS 状态选择器决定外观，支持运行中切换）。
  - 词缀：ghost/icon/text/link/bare/details/guide/versionSummary/close/copy → `ghost`；`danger|destructive` → `action-danger`；`primary|accent|cta` → `action-accent`；`secondary|outline|toolbar|pill|registryToggle|addButton|addMore|footAction|move-btn|benefit-btn|solid` → `action`；其余按钮一律 `ghost`。`ghost` 不写标记/内联且 `continue`，不进入通用表面判断。
- **为什么必须显式排除 ghost**：实测裸 `.dsm-btn`（`border:1px solid transparent`）被清底后透明但 `borderTopWidth=1`，通用 `markSurface` 把它当选卡，染 bg-base 15% 并加 12px 圆角，违背「幽灵按钮保持裸」；现在 ghost 保持 `rgba(0,0,0,0)`、`shadow:none`、无 `data-easy-surface`。
- **写入与样式**：`markActionControl(el, kind)` 写 `data-easy-control=kind` 与内联 `background-color: var(--easy-ctl-fill) !important`。中性 action/field：label-secondary `var(--easy-ui-a)` + 墨层 42% 内描边；accent：brand `var(--easy-ui-a)` + 品牌描边 + 5px 柔光；danger：`var(--easy-danger)`（沿用 tokens 骨架，不写角色色字面量）+ 同色描边；`action-state` 基态透明、active 由 `aria-pressed=true`/`aria-selected=true`/`aria-checked=true` 切到 accent；action 额外识别 `aria-expanded=true`、类 `active/_active/-active`、`data-state=active|on`。无 `--easy-ctl-boost`、无硬编码填充 alpha、无圆角声明。
- **运行态探针**：`scripts/probe-controls.mjs` 扩为 12 个 action/field 夹具 + 5 次配置渲染（15 action、15 聊天门控、0、30、100）。实测 15%：primary/accent bg `brand/0.15`+5px halo；neutral/outline/pill-off/field `label-secondary/0.15`+hairline；danger `rgb(229,72,77)/0.15`；ghost/裸 `.dsm-btn` 透明无表面标记；`act-pill-on`、`act-press-on` 强调态；toggle `aria-pressed` 与 pill active 类交换后颜色即时迁移；chat 门控下所有 action 标记为 null。0% 全透明；30% primary `0.30`；100% 标记清理、primary/field 恢复宿主不透明原色。
- **离线与变异**：`check.mjs` 1547 → 1555（8 条）。变异 M100–M108 全部打红：幽灵回退通用表面、字段掉出分类、danger 写死15%、删 aria-pressed 分支、去掉 pluginPage 门控、ghost 被入队、写固定 kind、取消未选中透明、删 5px 柔光。未验证真实插件页整页视觉，待重载；未覆盖所有第三方插件自定义按钮/状态组件，后续依截图补词缀。

### 0.36.21：P2 主题矩阵与控件文字对比度

- **真实主题核对**：从宿主 `dsh-client-ui-theme/lib/client.js` 读出默认 alias：深色 `brand-primary=#f9fafb`、`label-primary=#f9fafb`、`label-secondary=#cfd3d6`、`label-primary-foreground=#0f1115`、`bg-layer-3=#353638`、`error=#f25a5a`；浅色对应 `#0f1115/#0f1115/#61666b/#ffffff/#ffffff/#ec1313`。此前 P0/P1 夹具用示意蓝 `#5686fe` + 固定白前景，不能代表真实 DSH 单色强调色，P2 的 `FIXTURE_CSS`/`LIGHT_THEME_CSS` 已改为真实 token，并在探针 driver 中给深色页面加 `data-ds-dark-theme`。
- **发现的真实缺陷**：把主按钮实色填充改成 15% 半透后，原反相文字（深色主题的深字、浅色主题的白字）落在半透填充上对比不足；WorkBuddy outline 的 `label-secondary` 文字在浅色 20% 起低于 4.5:1。`applyUiAlpha()` 现在同时写 `--easy-ctl-accent-fg / --easy-ctl-neutral-fg / --easy-ctl-danger-fg`，按 `data-ds-dark-theme` 与滑块阈值选择 `label-primary` 或 `label-primary-foreground`：accent 深45/浅60，neutral 深55/浅90，danger 深85/浅不切（阈值101）。CSS 三类规则分别 `color: var(--easy-ctl-*-fg, var(--dsw-alias-label-primary,#f2f4f8)) !important`；accent 激活规则因在 neutral 之后且同属性，激活态自动用 accent-fg，失活回落 neutral-fg。
- **对比度依据**（sRGB 线性混色、纯色底估算）：accent 深色 15→11.3、40→4.7、45 反相4.5、95→16.3；浅色 15→13.7、55→4.5、60 反相4.9；neutral 深色 15→12.4/50→4.5/55 反相4.6；浅色 15→15.4/85→4.6/90 反相4.6；danger 深色 15→14.6/80→4.4/85 反相4.5（此端最低4.4），浅色 15→14.7/95→4.3。以上为理论文字对比度，未做截图 OCR 或真机壁纸底测试。
- **探针矩阵**：`scripts/probe-controls.mjs` 真实深/浅；主验证序列 dark `15,0,30,40,45,60,85,100` + light `15,55,60,90` + dark15 chat门控。断言覆盖各档填充/墨层/thumb、阈值前后 `getComputedStyle().color`、禁用 opacity、幽灵无标记/无 surface、实时 `aria-checked/:checked/aria-pressed/class active` 迁移；`--shot` 出深色 15% 截图、`--shot-light` 出浅色 15% 截图。探针输出 `CONTROL PROBE OK`。
- **契约**：1555→1556（替换并扩展前景阈值断言）。旧 `applyUiAlpha` 检查切片 900→1800 字节。变异 M200–M204 全红；此轮仅调文字前景与夹具/契约，未改填充透明度、墨层、几何或新增控件类型。真机重载验收、hover/focus 交互态人工验收仍待用户执行。

### 0.36.28：卡片顺序对调 + 冰皇与清宵拉开差异

- **卡片顺序**：`PACK_ROSTER` 改为 默认 → 赛博朋克 → 清宵 → 冰皇。三列栅格下冰皇仍在第二行第一列。
- **差异量化工具**：`easy-style-pack-forge/tools/diff-packs.mjs` 逐条比对两个包的结构（动画曲线、时长、切角、光晕有无、棱面/斜纹/径向），排除颜色。改造前冰皇 vs 清宵是 **0/23**，即纯换色克隆；现在是 **13/23**。
- **框架新增三条正交轴**（`lib/spec.js` 的 `DESIGN_AXES`）：
  - `rowMark` wash/spine/outline —— 选中行宣告方式
  - `light` glow/frost/flat —— 光的质感
  - `reveal` sweep/scan/bevel —— 悬停揭示什么
  这三条是纯视觉可感知且互相正交的，用来区分「同属暗色古典慢速」的两个包。加轴时默认值取旧行为，所以既有四包不重生成也保持原样。
- **加新包的判断顺序**：先用 `diff-packs.mjs` 量差异。若低于 10/23，说明轴组合撞了，先改轴再谈配色。**只换色不算新风格**，这是框架的核心判据。
- **保留相同的 10 项是刻意的**：字体锁定、滚动条、底板、焦点环、侧栏细节、输入框、空状态、发送提示、标签页接管属于「机制」，共用实现才不会有噪音。

## 0.36.36 修订：插话行、用户气泡、悬浮代码区与标题栏底板

- 插话行（QueueDock 面板 `[data-queue-dock] > [class*='_panel']`）与所有用户发送气泡（普通用户 `[data-chat-flow-kind="user"]`、插话 `steering`、pending、submission echo 下的 `[class*='_bubble']`）统一使用固定风格包底色色相：`color-mix(in srgb, var(--easy-surface-base, #2c2c2e) var(--easy-ui-a, 100%), transparent)`，跟随「界面不透明度」设定值；不再锁 100%，也不再叠加底板纹理（`background-image: none`）。移除 queueRows 的 generic `markSurface` 循环，`surfaceYields` 跳过 queue/steering/用户气泡专用表面；清底规则豁免新增普通用户气泡选择器。
- 悬浮代码区（鼠标悬停代码文件路径触发的 HoverCard preview，内容节点 `[data-changes-hover-preview]`）：外层 `span[class*='_preview']:has(> [data-changes-hover-preview])` 固定 100% 风格包底板（`--easy-surface-base` + `--easy-surface-plate`）并加包色描边/投影；内层 `[data-changes-hover-preview]` 透明，避免双叠。文档预览 `[data-code-preview]` 与聊天代码块正文不属此改动，保持原样。
- 标题栏：悬浮代码区路径栏 `[data-changes-hover-preview] > [class*='_header']` 与聊天代码块标题栏 `[data-code-block-banner]` / `[class*='_bannerWrap']:has(> [data-code-block-banner])` 背景色用 `--easy-surface-base` 参与 `color-mix(... var(--easy-ui-a, 100%) ...)`，继续按既有界面不透明度规则缩放，不锁定 100%。
- 清底规则（hub 与 wallpaper chunk）豁免：`[data-queue-dock] *`、steering/pending/echo 子树、`[data-code-block-banner] *`、`[class*='_bannerWrap']`；`surfaceYields` 跳过 queue dock、steering 子树与代码标题栏相关节点，避免通用表面层覆盖专用底板。
- 检查：`check.mjs` 1601→1604（改写 steering 行测试，新增用户/插话气泡 UI 不透明度断言、悬浮代码区固定100% 与悬浮/代码标题栏 UI-alpha 断言；清底豁免列表同步）。未改框架生成器。

## 0.36.36 修订：修复清底误伤文字 + 回到底部按钮与 Tooltip 包材质

- 用户确认收窄清底规则并实施：`lib/client.js` 与 `lib/client.wallpaper.js` 的两条外壳清底规则内联同一份豁免字面量，豁免主按钮 `[class*='_primary']`、回到底部 `[class*='_toBottom']`、状态标签与 `[role='tooltip']`；不滥豁免所有 button/input，保留原有控件层（ghost 透明、输入框按界面不透明度着色），只清布局表面；防止发送按钮背景被清后只剩深色图标、宿主主按钮黑字压暗底、状态标签失去底座。
- 框架 `lib/generate.js` 与四个包插件的 `primaryButton` 选择器从宽泛的 `[class*='_primary']` 收窄为 `[data-composer-seat] button[class*='_primary']`，只给对话发送按钮上包风格，不再命中插件市场的 `O0EOaW_primary`（「全部更新」等）。
- 回到底部按钮按方案 A：清底规则放行 `[class*='_toBottom']`，并在 hub 为激活包加 90% 包底色 `--easy-surface-base` + `--easy-surface-menu-plate` 小表面光晕 + 包主色描边/暗色投影 + `--easy-paper` 图标，悬停更实；不依赖界面不透明度/底板不透明度。
- 宿主 Tooltip 气泡（`[role="tooltip"][data-side]`，含挂到 body 的 portal 与侧栏内联）统一使用 `--easy-surface-base` + `--easy-surface-menu-plate`，固定 100% 不透明、不受界面/底板透明度影响；文字用 `--easy-paper`，加包主色细边与投影；不改 Tooltip 的显隐/opacity 动画。
- 插件检查：`check.mjs` 更新清底断言并新增 4 条回归（清底豁免一致、四包 primaryButton 收窄、回到底部包材质、Tooltip 固定不透明包底板）；断言 1597→1601。框架版本 1.10.0；selfcheck 53 项；vendor 同步。

## 0.36.36 修订：风格包忽略减弱动态 + 蕾米埃尔顶部双翼

- 用户决定：套用风格包时无视 `prefers-reduced-motion`，不准备降级方案，所有效果始终展示。框架生成器移除 `reducedMotion()` 输出；四个插件分片（清宵/赛博/冰皇/蕾米埃尔）移除各自 `@media (prefers-reduced-motion: reduce)` 块；hub 通用 `[data-easy-overlay]`/`[data-easy-motion]` 降级块也移除。壁纸自己的 reduced-motion 播放策略不改。
- 顶边新增 `topEdge: "wings"`（方案 B）：左右各 32% 宽镜像短光带，贴左上/右上角从外侧对称呼吸，中心留空；蕾米埃尔 `spec/remielle.spec.json` 改为 `wings`，`forge --regenerate` 重新生成并同步插件 `lib/client.remielle.js`。生成器保留旧 `curtain` 能力，但不再被任何包使用；能力矩阵为蕾米埃尔登记“顶边双翼”。
- 验证：服务端框架 1.9.0（selfcheck 52 项、accept/forge 50 项；wings 双半幅/对称原点/无 reduced-motion 生成检查）；插件 check.mjs 改为断言四包都不含 `prefers-reduced-motion`（1629 条断言）并断言蕾米埃尔 wings；旧清宵 reduced-motion 断言与 cyberpunk squash 变异的对应旧断言已移除。

## 0.36.36 修订：蕾米埃尔回退 cut 前的 rail 样式

- 用户明确“不要切角了，回退到之前的样式”。`spec/remielle.spec.json` 已将 `design.blockMark` 从 `shape` 回退为 `rail`，`copy.emptyLine` 去掉 `◇`，删除 `identity.shapes.accent=cut` 与未引用的 `identity.glyphs.alt`。
- `forge --regenerate` 重新生成 `out/client.remielle.js` 并同步插件 `lib/client.remielle.js`：代码块恢复 `pre { position: relative; padding-left: 14px }`、`pre::before` 渐变竖线、`pre::after` 45° 斜纹；切角 `clip-path` 与内描边已移除。
- 框架保留 `blockMark: "shape"` 可选能力与 shape 分支纹理，但当前四包均不使用；自检 49 项、accept 52 项通过；插件检查通过。未提交/推送。

## 0.36.36 修订：冰皇字体改为极夜无衬线（方案 B）

- **问题**：原 `--easy-display` 为 `Source Han Serif SC / Noto Serif CJK SC / Songti SC / SimSun / STSong / Georgia, serif`，本机无思源宋体与 Noto Serif CJK，实际显示回退成 SimSun，字形难看；`design.type: display` 与衬线栈也不一致。
- **对比与拍板**：用真实 frostcrown 预览 CSS + 同页字体样张渲染 A（Noto Serif SC + Cormorant Garamond）/ B（Noto Sans SC + Candara）/ C（LXGW WenKai + Cinzel）三套图，用户选 **B 极夜锋刃**。
- **修改**：`spec/frostcrown.spec.json` 的 `palette.displayStack` → `'Candara', 'Noto Sans SC', 'Microsoft YaHei UI', 'Microsoft YaHei', sans-serif`，`labels.fonts` → `极夜无衬线 / POLAR SANS`；用 `forge --regenerate` 重新生成 `out/client.frostcrown.js`（框架 1.7.0）；插件 `lib/client.frostcrown.js` 同步字体栈与开关名，保留插件手工的 `--easy-surface-base:#060b1e` 等材质（与生成产物只差表面基色）。
- **检查**：`check.mjs` 新增冰皇本地无衬线栈断言（1600→1601）；`accept` frostcrown 52/52；CJK 清单 777 未变；待真机重载验证字体显示。

## 0.36.36 修订：对话区 tab 材质脱离底板层 + 清宵底板键修复

- **实测与根因**：DSH desktop Local Storage 里当前 `remielle` 与 `cyberpunk` 均为 `plate:true, plateOpacity:0`；`#easy-plate-layer` 不存在 → `data-easy-plate-active` 为 null → 原 `[data-easy-plate-active="on"] [class*='_viewArea'] ...` 规则全部不命中。离线四包探针在 `plateOpacity=40` 时四包材质一致、在 0% 时赛博/冰皇/蕾米埃尔均退回原生 `rgb(24,25,28)`/`rgb(35,35,36)`。清宵 `syncPaper` 读 `paperOpacity`（滑块键是 `plateOpacity`）→ `Number(undefined)=NaN` → alpha=1，底板永远存在。
- **门禁**：`lib/client.js` 的 tab 规则直接使用选择器 `body[data-easy-ui="on"][data-easy-pack]:not([data-easy-pack="none"])`（不新增模块常量，避免探针抽取 CSS 时求值失败）；新增 `[class*='_viewArea'] > *:not([class*='lc-'])` 清底；原 `.lc-root`/`.lc-card`/`.lc-pulse-header`/`.lc-pulse-inspector` 及 dark/light 变量重映射全部改用 `PACK_UI_GATE`（不再依赖 `data-easy-plate-active`）。frame 让位/全局 plate 规则保持不变。
- **清宵**：`lib/client.qingxiao.js` 的 `api.value("paperOpacity")` 改为 `plateOpacity`；`LEGACY_KEYS.qingxiao` 增加 `paperOpacity: "plateOpacity"`。
- **探针与变异**：`probe-pack-coverage.mjs` 覆盖 4 包 × 深色 × plate 0/30/60/100；0% 断言无 plate layer、tab 根透明、lc 卡片 18%、子表面 24/24/20；`check.mjs` 1598→1600 新增 tab 门禁/清底/清宵键/迁移断言；`mutate-tab-material.mjs` 4 个变异（旧 plate-active 门禁、去掉 tab 根清底、清宵读回 paperOpacity、删迁移）全部 CAUGHT。`npm run check` 重新接入 `probe-pack-coverage.mjs` 并接入该变异脚本。
- **验证边界**：仅离线探针与静态/变异；未做前台点击（按用户约束不抢鼠标）。用户随后真机确认四包在底板 0%/50%/80% 下 轨迹/上下文/编队 与清宵滑杆均修复成功；经验已同步到 `easy-style-pack-forge` 1.6.0（`lib/validate.js` 48→52 项、`selfcheck` 35 项、`read-rendered` 输出三个 surface 变量、`FRAMEWORK.md` / `验收取证.md` / `SKILL.md` 新增第 10 层真机 tab 检查，vendor 快照已更新）。

## 0.36.36：设置页全分页面 token 覆盖 + 上下文/编队派生表面 + 可视化鲸蓝预览

- **对话区上下文/编队**：
  - 真机截图后仍有内部原生底色：`.lc-agent-card` 用 `--lc-subpanel-bg`，`.lc-stat`/搜索框/提示用 `--dsw-alias-bg-layer-2`，`.lc-core-kv`/`.lc-gran` 用 `--lc-control-track`，`.lc-comms-event` 等底层用 `--dsw-alias-bg-layer-1`；这些派生变量在 body 上已求值，故在 `.lc-root` 只改 layer 变量不会自动影响它们。
  - 新增规则仅在 `body[data-easy-ui="on"][data-easy-plate-active="on"] [class*='_viewArea'] .lc-root` 命中：重映射 `--dsw-alias-bg-layer-1`（deep 18% / light 82%）、`--dsw-alias-bg-layer-2`（24/86）、`--lc-subpanel-bg`（24/86）、`--lc-control-track`（20/84），全部基于 `--easy-surface-base`；`.lc-card`/`.lc-pulse-header`/`.lc-pulse-inspector` 明确用 `--easy-surface-base` 18%/82%。不触碰 lc- 清底豁免、图表标记和 tooltip；0% 时规则不命中恢复原生。
- **设置页全分页面**：
  - 现有面板规则扩展为同时重映射 `--dsw-alias-settings-card-fill` 46、`--dsw-alias-bg-base` 58、`--dsw-alias-bg-layer-1` 46、`--dsw-alias-bg-layer-2` 54、`--dsw-alias-bg-layer-3` 64、`--dsw-alias-bg-module-platform` 62、`--dsh-mem-bg-card` 46、`--dsh-mem-bg-inset` 52，以及 qwenwork-connect 在 `:where(body,:host)` 派生的 `--dpui-base` 58、`--dpui-surface` 46、`--dpui-overlay` 54、`--dpui-card` 46、`--dpui-plate` 46、`--dpui-plate-hover` 54、`--dpui-selected` 58（均基于 `--easy-surface-base`，固定不随底板/UI 滑块）；严格限定在 `[data-shortcut-modal="settings"]`。这覆盖接入 Agnes（inline `var(--dsw-alias-bg-layer-*)`、header bg-base）、Trae/WorkBuddy（sticky tab 用 layer2/3）、千问办公（顶部 tab 用 `--dpui-selected`/`--dpui-*` 派生变量）、记忆（派生 `--dsh-mem-*`）等分页面；按钮文字/边框/状态色继续宿主；控制件（layer3）也随固定半透明材质，探针同步调整预期。
  - 费用：解码 dsh-cost-meter 的压缩 CSS 后确认 `.cm-section,.cm-stat-dialog,...{background:var(--cm-opaque-base,#fff); background:rgb(from var(--dsw-alias-bg-layer-2,...) r g b / 1)}` 强制 alpha=1，token 重映射无法穿透；新增只在 `[data-shortcut-modal="settings"] .cm-section` 上 `background-color: transparent !important; background-image: none !important;`，让固定面板底板透出；`.cm-card,.cm-budget` 背景用 layer1 已随重映射，`.cm-budget-bar` layer3 同理。
- **可视化鲸蓝预览**：`@nagi-ovo/dsh-visualize` 的 `VisualizeSection` 用 sandbox `srcdoc` iframe 预览；鲸蓝 `STYLES.whale.vars={}`，`.card` 背景取宿主 `--dsw-alias-bg-layer-1` 经 body 读取，父级设置面板 CSS 无法注入 iframe。新增 `patchVisualizePreviews()`（位于 `paintSurfaces()` 之前并调用）：仅当 active pack 且设置弹窗存在时，在 `[data-shortcut-modal='settings']` 内查找 `iframe[srcdoc]` 且包含 `var STYLE = "whale"` 的预览，向 srcdoc 注入 `<style data-easy-viz-card="<base>">:root{--dsh-viz-card: color-mix(in srgb, <base> 46%, transparent) !important;} .card{background: color-mix(in srgb, <base> 46%, transparent) !important;}</style>`；保存原始 srcdoc 以便 pack 切换重注入；`surfaceRecordsRelevant` 忽略已带 `data-easy-viz-card=` 的 srcdoc 变更防循环，observer attributeFilter 增加 `"srcdoc"` 以捕获 React 重设/后续挂载；默认包、`data-easy-ui` 关闭、非设置页、非 whale 预览均不触碰。
- **探针** `scripts/probe-pack-coverage.mjs`：
  - 新 fixture：`host-control`（layer3）、`host-tab`（bg-base）、`host-layer2`、`mem-card`/`mem-inset`（dsh-prime-memory 派生）、`dpui-tab`（selected）/`dpui-card`（qwenwork 派生）、`.cm-section`（cost-meter 强制不透明根）、`lc-agent`（lc-subpanel-bg）、`lc-stat`（layer2）、`lc-core`（lc-control-track）、隐藏 whale iframe（srcdoc 含 `var STYLE = "whale"`）。
  - 断言 active pack：host 控件/标签/块/记忆卡分别 alpha 64/58/54/46/52（surface base）；dpuiTab 58、dpuiCard 46；cmSection `rgba(0,0,0,0)`；lc 卡/agent/stat/core 分别 18/24/24/20（light 82/86/86/84）；whale 预览 srcdoc 含匹配 base 的 `data-easy-viz-card` 与 46% color-mix；0%/30/60/100 都保持设置固定材质与 whale patch。默认包 none：全部宿主原色、不 patch whale。uiAlpha100：不 patch whale。
- **断言与变异**：check 1587→1588（设置断言更新；lc 断言更新；新增 visualize whale 作用域/标记/注入/调用/`srcdoc` 观察器断言）。M626 删 `--dsw-alias-bg-base` 映射；M627 改 layer3 64→10%；M628 删 `--dsh-mem-bg-card` 映射；M629 删 `--lc-subpanel-bg` 重映射；M630 改 lc-root layer1 18→90%；M631 改 lc 卡片 `--easy-surface-base` 18→52%；M632 将 whale iframe 查询从 panel 放开到 document；M633 去掉 whale 样式特判；M634 删 `--dpui-selected` 映射；全部 CAUGHT。既有 M623–M625 保持 CAUGHT。
- **验证边界**：本轮无前台交互；用户正在使用应用，故未再后台点击设置页做真机视觉截图，依据为源码 DOM/样式审查 + 真实 hub 的三包×主题矩阵离线探针 + 静态断言/变异。真机重载后需复验列出的设置分页面与上下文/编队子区域。版本 0.36.35→0.36.36；未提交/推送/发布。

## 0.36.35：dsh-context 大卡片降不透明度 + 子树免通用 tint

- **复看证据**：`0.36.34` 真机重载后，宿主 `[data-dsh-panel-host]` 已透明且不再带 `data-easy-surface`；`上下文`/`编队` 仍有视觉问题，分析为：
  - `.lc-card` / `.lc-pulse-header` / `.lc-pulse-inspector` 仍使用 `color-mix(in srgb, var(--dsw-alias-bg-layer-1, #232324) 52%, transparent)`，在深色主题下把底板/壁纸遮掉近一半；
  - 真机此前扫描到 `上下文` 内 `.lc-detail` / `.cm-plan-host` / `.lc-stat-tip-prices` 等透明描边块带 `data-easy-surface="on"` 和内联 30% UI-alpha 底色，叠在卡片上进一步压暗底板。
- **改动**：
  - 深色主题卡片壳 alpha 52%→18%：`color-mix(in srgb, var(--dsw-alias-bg-layer-1, #232324) 18%, transparent) !important;`；浅色保持 82%；规则仍只在 `data-easy-ui="on"` + `data-easy-plate-active="on"` 命中，0%/100% 回宿主原生。
  - `surfaceYields(el)` 在祖先遍历中增加 `node.matches("[class*='_viewArea'] .lc-root, [class*='_viewArea'] .lc-root *")` 返回 true；`markSurface(el)` 增加同选择器返回 false。通用 surface 扫描不再进入 dsh-context 视图子树，图表标记/透明描边块保持自身样式。
  - 验证注意：先确认页面加载的是新代码；本轮用后台 F5 重载（不抢占鼠标/焦点），后台截图确认 `上下文`、`编队` 卡片透出底板，`轨迹` 保持。
- **探针** `scripts/probe-pack-coverage.mjs`：
  - fixture 在 `.lc-card` 内增加透明描边 `#lc-inner`，断言 `lc-inner.surface===null`、`inlineBg===""`、`bgColor===rgba(0,0,0,0)`；
  - 深色卡片期望 alpha 0.18（浅色 0.82）；其他断言（frame yield、lc-root 透明、host panel mount 透明、设置页固定 46/62、plate alpha 30<60<100、默认包、uiAlpha100）保持；输出已更新为 `dark 18% / light 82%`。
- **检查与变异**：`check.mjs` 1586→1587，更新既有 `darkBlock` 断言为 18%，新增 `dsh-context tab subtrees stay exempt from generic surface tinting` 断言两处守卫。变异：M623 将 18% 改 80% → CAUGHT；M624 删 `surfaceYields` 的 lc-root 守卫 → CAUGHT；M625 删 `markSurface` 的 lc-root 守卫 → CAUGHT。
- **状态**：本地版本 0.36.34→0.36.35；README/CHANGELOG/DEVELOPMENT 同步；未提交/推送/发布。

## 0.36.34：宿主 panel host 误标修复

- **根因（真机实证）**：`document.body` 下存在宿主的全屏浮动面板挂载点：
  - `div[data-dsh-panel-host="true"]`，计算样式 `position: fixed; z-index: 25;`，rect `(0,0,3072,1688)`，子节点为隐藏的 `.bottomPanel.bottomPanelHidden`；
  - 它被 `paintLooseSurfaces()` 的 `consider()` 命中（fixed/absolute + 透明 + 面积足够大 + textContent≥4），`markSurface()` 加上 `data-easy-surface="on"` 和内联 `background-color: color-mix(in srgb, var(--dsw-alias-bg-base) var(--easy-ui-a), transparent) !important`；`uiAlpha:30` 下计算值 `color(srgb 0.0823529 0.0823529 0.0901961 / 0.3)`；
  - 该节点 z-index 25 在 frame（z auto）之上，成为全屏洗色层，盖住 `#easy-plate-layer`。因此 `0.36.33` 修好的 frame 透明 / lc-root 透明 / lc-card 52% 半透明都被这层 30% 背景洗掉，`上下文`、`编队` 视觉上仍看不到底板；`轨迹` 因为无卡片叠加，受影响较轻。
- **修复**：
  - `surfaceYields(el)` 向上遍历（≤8 层）时，发现 `node.hasAttribute("data-dsh-panel-host")` 即返回 true；`paintLooseSurfaces` 的 `consider()` 与 frame 组件扫描都会跳过挂载点及其子树；
  - `markSurface(el)` 增加 `el.hasAttribute("data-dsh-panel-host")` 直接返回 false 的第二道守卫；
  - 宿主 panel 内实际内容（bottomPanel 等）继续使用宿主自己的背景与交互，不纳入 easy-style 的 surface 染色。
- **验证**：
  - 重载后真机 Console：`[data-dsh-panel-host]` computed `backgroundColor: rgba(0, 0, 0, 0)`、`data-easy-surface: null`、`style: null`；`上下文`/`编队` 页 `#easy-plate-layer` 存在（frostcrown plateOpacity80），frame 透明、lc-root 透明、lc-card 52% 半透明，底板可见。
  - `scripts/probe-pack-coverage.mjs` 增加 `[data-dsh-panel-host="true"]` body 子节点 fixture（fixed inset0 z25 透明 + 子节点 bottom-panel 文本）与 `panelHost/panelChild` 读取；三包 × 深/浅 × 各底板不透明度、默认包、uiAlpha100 均断言 `bgColor===rgba(0,0,0,0)`、`surface===null`、`inlineBg===""`；同时移除两处守卫运行探针时在 `qingxiao/dark/0` 等触发 host panel mount 染色失败（探针变异红灯）。
  - `check.mjs` 1585→1586：新增 `host floating-panel mount containers never become loose surfaces`，断言 `surfaceYields` 与 `markSurface` 两处 `data-dsh-panel-host` 守卫；M621/M622 全部 CAUGHT。
  - 回归：`probe-pack-coverage`、`probe-pack-surfaces`、`probe-ui-cascade`、`probe-controls` 通过；CJK 770 字一致；本地版本 0.36.33→0.36.34；未提交/推送/发布。真机重载后用户可见 `上下文`、`编队` 页底板透出明显。

## 0.36.33：对话 tab 底板遮挡修复（frame 自身 + dsh-context 大卡片）

- **真机证据（仅重载，不改设置）**：
  - `document.body`: `data-easy-pack="frostcrown"`, `data-easy-ui="on"`, `data-ds-dark-theme`, `#easy-plate-layer` 存在；`easy-pack-frostcrown` 配置 `darkLock:true`, `plateOpacity:80`；`easy-cfg` 旧记录 `uiAlpha:30`。
  - `轨迹`：`.an3WzG_viewArea` 及所有 ≥240×100 后代均透明；frame `.mP3x-q_frame` 计算 `background-color: color(srgb 0.0823529 0.0823529 0.0901961 / 0.3)`（UI-alpha 洗色），遮住了底板。
  - `上下文`：viewArea 透明，`.lc-root` 根透明(dark)，但大量 `.lc-card` 为不透明 `rgb(35,35,36)`（`--dsw-alias-bg-layer-1`）；`编队`：`.lc-pulse-header`/`.lc-card`/`.lc-pulse-inspector` 均不透明 `rgb(35,35,36)`。宿主清底规则 `*:not([class*='lc-'])` 跳过它们。
  - `轨迹` 同路径；`上下文`/`编队` 来自 `dsh-context` 的 `conversation.view` 注册：id `context` order20 label `tab.context`，id `fleet` order30 label `tab.fleet`。
- **修复 1（frame 让位）**：hub `plateLayer` 增 `syncPlateActiveAttr()`：在 `paint(css)` 空值分支、非空 append 后、`remove()`、`sweepPlateLayers()` 后同步 body 属性 `data-easy-plate-active="on"`（无 `#easy-plate-layer` 时移除）。CSS：
  - `body[data-easy-ui="on"]:not([data-easy-plate-active="on"]) SHELL_FRAME_SELECTOR` → 原 UI-alpha tint（`rgba` + `color-mix`，fallback保留）。
  - `body[data-easy-ui="on"][data-easy-plate-active="on"] SHELL_FRAME_SELECTOR` → `background-color: transparent !important; background-image: none !important;`。
  - `SHELL_FRAME_SELECTOR` 后代清底规则从 `:has(#easy-plate-layer)` 改为 `body[data-easy-ui="on"][data-easy-plate-active="on"] ... *:not([class*='lc-'])`；`lib/client.wallpaper.js` 的 frame tint / transparent 规则同步 `:not([data-easy-plate-active="on"])` / `[data-easy-plate-active="on"]` 门控。保留 `uiAlpha=100` 时 `data-easy-ui` 移除、宿主原生覆盖的边界。
- **修复 2（dsh-context 大表面）**：仅在 `data-easy-ui="on"` + `data-easy-plate-active="on"` 命中：
  - `[class*='_viewArea'] .lc-root` background-color/image 清空。
  - `.lc-card` / `.lc-pulse-header` / `.lc-pulse-inspector`：`background-color: color-mix(in srgb, var(--dsw-alias-bg-layer-1, #232324) 52%, transparent) !important;`；浅色主题覆盖为 82%。
  - `lc-` 图表/工具条豁免保留，只改页面根与大卡片壳；0% 时无 plate 层，规则不命中，恢复宿主不透明；tooltip 等不涉及。
- **探针** `scripts/probe-pack-coverage.mjs`（真实 hub + 三 pack chunk，宿主模拟 frame/viewPage/lc-root/lc-card/lc-pulse-header/lc-pulse-inspector）：对三包 × 深/浅（深色 op0/30/60/100；浅色 op0/60）断言：
  - 设置页 hostCard/module 固定 46%/62%、hostControl 保持宿主、overlay/mask 透明；
  - op0：frame 保留 UI-alpha tint（深色 15%、浅色 15% 对应 bg-base）；viewPage 宿主 `layer2`；lcRoot 宿主 `rgb(24,25,28)`、lcCard/Header/Inspector 宿主 `layer1` 不透明；
  - op>0：frame `rgba(0,0,0,0)`；viewPage 透明；lcRoot 透明；lcCard/Header/Inspector 为 layer1 52%（light 82%）半透明；plate 层 glow 来自对应包且 alphaSum 30<60<100；
  - 默认包 none 全部宿主原生；`uiAlpha=100` 时 `data-easy-ui` 移除且 viewPage/lcCard 宿主不透明。
  - 输出 `PACK-COVERAGE PROBE OK`。
- **离线断言**：check.mjs 1583→1585。更新旧断言（frame tint 门控、frame yield、plate yield 属性、wallpaper frame 门控），新增 `plate-active` frame 透明规则断言、属性同步计数断言（`syncPlateActiveAttr` ≥4 处调用、≥2 处属性操作）、dsh-context `.lc-root/.lc-card/.lc-pulse-header/.lc-pulse-inspector` 半透明材质与浅色 82% 断言。变异 M610–M620 全部 CAUGHT（去 frame 门控、换回 `:has`、改属性名、删同步调用、换清底选择器、lc-root 改红、卡片 52→80、浅色 82→60、改页头选择器、wallpaper tint 去门控、wallpaper transparent 去 active）。
- **真实 DSH 重载后实测**（DevTools Console）：
  - `编队`：frame `rgba(0,0,0,0)`；lc-root `rgba(0,0,0,0)`；`.lc-card.lc-agents` / `.lc-pulse-header` / `.lc-pulse-inspector` 均 `color(srgb 0.137255 0.137255 0.141176 / 0.52)`；plate true active on。
  - `轨迹`：frame `rgba(0,0,0,0)`；viewArea 内 ≥240×100 非透明背景列表为空。
  - `上下文`：frame/root `rgba(0,0,0,0)`；`.lc-card` `color(srgb 0.137255 0.137255 0.141176 / 0.52)`；plate true。
- **版本**：本地 0.36.32→0.36.33；README/CHANGELOG/DEVELOPMENT 同步；未提交/推送/发布。真机重载后已确认上述三 tab 可看到底板透出（卡片半透明），设置页内部分页面仍正常。

## 0.36.32：设置页内固定半透明材质 + 对话区 tab 底板跟随

- **用户确认**：设置页内部卡片使用固定半透明材质（非完全透明），并保留“界面不透明度 100% 时宿主原生界面遮住底板”的边界；按此实现。
- **设置页根因与通用规则**：GeneralSection、AccountSection、ModelsSection 等的页面卡片使用 `--dsw-alias-settings-card-fill`，它在 body 上已求值为不透明 `--dsw-alias-bg-layer-2`（在面板上只改 bg-layer-2 不会改变该别名）；WebSearch/Models 编辑区等内嵌面板使用 `--dsw-alias-bg-module-platform`。在 `body[data-easy-pack]:not([data-easy-pack="none"]) [data-shortcut-modal="settings"]` 同一规则内重映射：
  - `--dsw-alias-settings-card-fill: color-mix(in srgb, var(--easy-surface-base, var(--dsw-alias-bg-layer-2)) 46%, transparent);`
  - `--dsw-alias-bg-module-platform: color-mix(in srgb, var(--easy-surface-base, var(--dsw-alias-bg-layer-2)) 62%, transparent);`
  这两个值固定在面板作用域，不引用风格包底板不透明度也不引用 `--easy-ui-a`；卡片圆角/边框、输入控件背景（`--dsw-alias-bg-layer-3`）、文字/状态色和弹窗/下拉菜单（portal 外）继续使用宿主语义。简单风格自有分区使用的 `--easy-panel` 不受影响。
- **对话 tab 根因与改动**：`paintViewArea(frame)` 原来对 `[class*='_viewArea']` 的直接子节点调用 `markSurface(kids[i])`，所以 tab 页根背景被内联写成 `--easy-ui-a` 的通用 tint，覆盖在全屏风格包底板上。现改为：循环 `kid = kids[i]`，`SURFACE_CHECKED.add(kid)`，若存在历史 `data-easy-surface` 则移除该属性并 `kid.style.removeProperty("background-color")`，不再 `markSurface`。`markSurface(el)` 新增守卫 `el.matches("[class*='_viewArea'], [class*='_viewArea'] > *")` 返回 false，动态挂载的新 tab 页也安全。底板不透明度 >0 时 `#easy-plate-layer` 存在，frame 清底规则清除宿主背景，tab 根透明后直接显示当前包 plate（由各包 `paperPlate` / `plateGradient` 实时控制 0% 时 `clearPlate()`）；0% 时底板层不存在、清底规则不命中，tab 根回宿主背景；默认包保持原生；`uiAlpha=100` 放弃插件覆盖的现有边界不变。
- **探针** `scripts/probe-pack-coverage.mjs`：真实 hub + 三个 pack chunk 通过 `require.async` 挂载，宿主模拟卡片/模块/输入与 `_viewArea` tab 页结构，配置 `easy-pack-<pack>` 的 `paperOpacity`/`plateOpacity` 与 `darkLock`。对三包 × 深/浅（深色 op0/30/60/100；浅色 op0/60）断言：hostCard 始终 `surfaceBase@0.46`、hostModule 始终 `surfaceBase@0.62`，0% 与 60% 背景串完全相等；hostControl 保持宿主 `bg-layer-3`；tab 根 0% 为宿主 `bg-layer-2`，>0% 透明且无 `data-easy-surface`/内联底色；plateLayer 存在且 glow 颜色来自对应包、alphaSum 在 30<60<100 严格递增；overlay/mask 仍透明；默认包 host card `rgb(44,44,46)` / module `rgb(26,27,30)` / tab 宿主填充；`uiAlpha=100` 时 gate 退出、带 plate 层但 tab 保持宿主不透明填充。输出 `PACK-COVERAGE PROBE OK`。
- **离线断言与变异**：check.mjs 1581→1583：更新 view-area 断言为“不再 markSurface、登记 SURFACE_CHECKED、清历史标记”；新增 `markSurface` 拒绝 `_viewArea` 根/直接子节点断言；新增设置面板材质别名 46%/62% 且不含 `--easy-ui-a`/`--easy-plate-layer` 断言。变异 M600–M608 全部 CAUGHT：删/改 card 或 module 映射与百分比、向材质混入 `--easy-ui-a`、在 paintViewArea 重新 markSurface、删 SURFACE_CHECKED 登记、删/弱化 viewArea 守卫、去掉旧内联底色清理。
- **版本与边界**：本地版本 0.36.31→0.36.32；README、CHANGELOG、DEVELOPMENT 同步；未提交/推送/发布。真机重载后仍需肉眼核对三包各设置分页面与对话/轨迹/统计 tab 的 0/30/60/100% 表现。

## 0.36.31：风格包底板延伸到 AccountMenu 与设置页面板

- **用户确认**：目标为 AccountMenu 弹出菜单卡片 + 设置页 `panel` 本体；采用 A（固定强度、独立于全屏底板不透明度），其他弹窗/遮罩/触发按钮不改，默认包保持宿主原生。
- **宿主结构（只读核对）**：AccountMenu 是 `SettingsRoot` 的 `settings.launcher` 渲染出的触发按钮 + `MenuSurface` portal；`MenuSurface` 根节点 `role="menu"`，内部 `div[aria-hidden="true"]`（`.material`）用 `--dsw-menu-surface-fill` + `backdrop-filter` 画背景。设置页是 `SettingsRoot` 的 `div[role=presentation]` + `aria-hidden="true"` mask + `[data-shortcut-modal="settings"]` panel（824×800，`background: var(--dsw-alias-bg-layer-2)`）。现有 hub 只用 `data-easy-account-menu` 标记缩放目标，并已把 overlay/mask 透明清除。
- **实现**：`lib/client.js` 新增两条 hub CSS 规则：`body[data-easy-pack]:not([data-easy-pack="none"]) [data-shortcut-modal="settings"]` 与 `...[data-easy-account-menu] > div[aria-hidden="true"]`，读取 `--easy-surface-base` / `--easy-surface-plate` / `--easy-surface-menu-plate`，`background-size: cover`、`background-position: center`、`background-attachment: scroll`。`markSurface` 增 `[data-easy-account-menu], [data-shortcut-modal='settings']` 守卫。`lib/client.qingxiao.js` / `client.cyberpunk.js` / `client.frostcrown.js` 在各自 body 变量块写入深色与 `:not([data-ds-dark-theme])` 浅色两组固定底板变量；颜色/光晕取自各自原全屏底板，AccountMenu 的紧凑版提高光晕权重。未新增设置项、计时器或 observer。
- **探针** `scripts/probe-pack-surfaces.mjs`：实际挂载 hub 与对应 pack chunk（`require.async` 解析 pack），构造 host MenuSurface/settings overlay-mask-panel 结构，读取计算样式。覆盖清宵 / 赛博朋克 / 冰皇 × 深/浅（浅色设置 `darkLock:false`、`plateOpacity:0`）与默认包 `none`：三包 settings/AccountMenu 底板颜色、紧凑版 alpha、host 圆角（设置 18px、菜单 14px）、overlay/mask 计算透明、触发按钮透明、无全屏 `#easy-plate-layer`；默认包 panel `rgb(44,44,46)` / menu material `rgb(31,33,38)` 且无 surface vars。输出 `PACK-SURFACES PROBE OK`。
- **离线断言**：check.mjs 1577→1581：hub 只重绘 settings panel + AccountMenu material 并使用盒内 `cover/scroll`；三包各自发布固定深/浅配方（base/panel/menu 颜色与 light 兜底）；三包配方互不相同；`markSurface` 保护这两个表面不被通用 tint/圆角覆盖。既有 overlay/mask 透明、token 契约（新增三个 surface token 写入 DEVELOPMENT 契约）检查继续通过。运行探针输出 `PACK-SURFACES PROBE OK`；变异 M500–M508 全部 CAUGHT：settings background-image 改 none、菜单选择器误打到根节点、清宵面板光晕/base/浅色选择器改错、删 markSurface 守卫、attachment 改 fixed、清宵紧凑菜单光晕改错、默认包作用域丢失（M501/M506/M508 因引号/规则重复改用精确子串/规则块定位）。真机重载与实际观感仍待用户验收。
- **文档**：版本号升至本地 0.36.31；README 当前版本/安装命令、CHANGELOG 本节、DEVELOPMENT 本节与 token 契约已同步。未提交、未推送、未发布。

## 0.36.27：卡片文案的真正来源是 chunk，不是 roster

- **`SettingsSection` 的解析顺序**：卡片三行是
  `def === undefined ? entry.name : (def.name || entry.name)`。
  **加载后的 chunk 导出优先于 `PACK_ROSTER`。** 只改 roster，chunk 一加载就被覆盖——本次就是这样：roster 已是「冰皇」，真机卡片仍显示「霜冕」。
- **改名的正确路径**：改 `easy-style-pack-forge/spec/frostcrown.spec.json` 的 `name` / `en`，再 `node tools/forge.mjs spec/frostcrown.spec.json` 重新生成。**不要手改 `lib/client.frostcrown.js`**，下次重新生成会被覆盖。
- **断言**「each roster row matches the name and en its chunk exports」逐个包比对两处，任一不一致即红。加包或改名时它替你查这一条。
- **连带教训**：真机卡片当时没有冰晶底板、只有两行，说明运行的 chunk 早于 0.36.26——`PACK_CARD_LAYOUT` 的 `stacked` 分支是随 chunk 一起生效的。**改 `lib/client.js` 与改 chunk 是两件事**：前者刷新即可，后者必须重新生成并复制，且客户端有缓存。

## 0.36.26：冰皇卡片按清宵排版重做

- **卡片名**：中文「冰皇」、英文 `ANASTASYA`。包 id `frostcrown` 与文件名不动；tagline 与包内文案保持原样。
- **卡片排版**：与清宵同构——`padding: 0` + 内层 `body`（`10px 12px`）+ 三行堆叠（16px/22px 衬线标题、11px/16px 副标题、10px/14px 等宽英文名）。四个数字是从 `.easy-packcard-qx` 抄来的，不是重新设计的：卡片是固定尺寸的方块，自创 padding 或行高就会像上一版那样 61px 矮在三个 79px 旁边。
- **装饰**：`plate::before` 大六边形、`::after` 小金晶体，`conic-gradient` 让棱面分色。**不要给它们加 `border`**：`clip-path` 会把描边一起裁掉，只剩几段断线，看起来像乱码。
- **卡片排版是能力声明**：`PACK_CARD_LAYOUT`（`stacked` / `inline`）在 roster 旁登记。原先渲染分支写死 `entry.id === "qingxiao"`，冰皇静默落进紧凑分支，CSS 依赖的 `.easy-packcard-body` 与 `.easy-packcard-plate` 根本不存在——卡片「差不多对」但丢了底板、padding 和英文行。加新包时**必须**在这张表里登记，否则断言「every card that styles .easy-packcard-body is registered stacked」会红。
- **`probe-cardart` 的局限**：它手写卡片 DOM，只能证明「CSS 对它拿到的 DOM 是对的」，不能证明「hub 真的产出那个 DOM」。判断渲染分支的问题要看 `client.js` 的 `PACK_CARD_LAYOUT` 与 `SettingsSection` 的三分支，不能只看探针绿。
- **变异**：新增 `scripts/mutate-card-layout.mjs`（3 条，全 CAUGHT）。它会在跑完后还原文件；若中途失败，`.tmp/mutate-card-layout.bak` 是原件。

## 0.36.25：第三个风格包与全开默认值

- **霜冕**（`lib/client.frostcrown.js`）由 `easy-style-pack-forge` 生成：spec 在 `D:\My AI\DSH_Arstra\easy-style-pack-forge\spec\frostcrown.spec.json`，配色从原神冰皇官方立绘提取，八条设计轴按人设判断（冰晶切角 + 缓慢霜息 + 宋体）。改它请改 spec 再重新生成，不要手改 chunk。
- **全部开关默认开启**：三个包的 `def` 全为 `true`。新断言「every switch in every pack defaults to on」遍历全部包，任何 `def: false` 即红——加新包时它会替你检查这一条。
- **三处包清单必须同步**：`check.mjs` 的 manifest id 校验、`check.mjs` 的 CJK `BUNDLES`、`check.mjs` 的 `packSrcs`，以及 `scripts/cjk-inventory.mjs` 的 `FILES`。漏掉 `cjk-inventory.mjs` 时字库扫描会漏掉整个新包，而 `check.mjs` 会报「unknown CJK character」——报错指向新包，根因却在扫描清单。
- **设置页排版豁免**：`cardRule` 正则只豁免列出的卡片类。加新包必须把它加进 `(qx|cp|fc)`，否则卡片的字距与切角会被「控制台必须保持宿主排版」那条断言拦下。这是**断言跟着清单走**，不是设计冲突。
- **`probe-cardart.mjs` 的截取锚点**：`packCardBlock()` 原以赛博朋克最后一条声明为终点，追加新卡后会把新卡截掉而探针照样通过。现在以「plate layer」注释为终点，多少张卡都能取全。改卡片 CSS 时别把这条注释挪走。

## 0.36.24：对话确认按钮警示橙字（方案 B · 信号橙）

- **用户拍板**：用户选方案 B（信号橙），并明确“其他弹窗暂时不改”。范围只含三处：`QuestionComposer` 主按钮（`[data-question-key]`，同一按钮文案随流程为提交/提交中/下一题）、`PlanReviewPanel`「同意执行」（`[data-plan-review-key]`）、`ApprovalCard`「允许」（`[data-approval-key]`；CUA 应用授权走同一 `conversation.approval.card` 插槽）。`RiskConfirmation`、`BuildApproval`、`TeamDisableConfirmation`、插件管理/连接器/退出/桌面通道确认等不改；「跳过」「要求修改」「拒绝」保持中性。
- **代码**：`actionControlKind()` 区分 `approval-allow` 与 `warning-primary`；扫描门控 `inConfirmDialog = closest("[data-approval-key], [data-question-key], [data-plan-review-key]")`，与 `work.pluginPage === true` 并联，输入框存在与否均可命中；普通弹窗 primary 不匹配这些根节点，仍按原 `action-accent`/无标记。新增 `CONTROL_WARN_FG_DARK="#ff9c55"`、`CONTROL_WARN_FG_LIGHT="#9a3412"`、`CONTROL_WARNING_FILL_MAX=17`、`CONTROL_APPROVAL_WARM_DARK_GAIN=1.07`、`CONTROL_APPROVAL_WARM_LIGHT_GAIN=0.67`、`CONTROL_APPROVAL_WARM_MAX=24`，保留 `CONTROL_APPROVAL_CARD_GAIN=4.8`；移除 `CONTROL_APPROVAL_GAIN=3.3`。
- **运行态 token**：`applyUiAlpha()` 写 `--easy-ctl-warn-fg`（深/浅橙）、`--easy-ctl-warning-fill-a = min(17%, round(value))%`、`--easy-ctl-approval-warm-a = min(24%, round(value×gain))%`，15% 时 warningFillA=15%、warmA 深16%/浅10%；`--easy-ctl-ink-a` 仍按原值升到96%。`runtimeVars` 增补三变量并移除旧 `--easy-ctl-approval-a`/`--easy-ctl-approval-fg`。
- **CSS**：`[data-easy-control="warning-primary"]` 用品牌 15%级别填充（按 warningFillA 上限） + keyline + 5px 品牌光晕 + 橙色字；`[data-easy-control="approval-allow"]` 用 `--easy-ctl-warn-fg` 色 16%（默认）暖底 + 橙色 keyline/8px 光晕 + 橙字；`approval-card`/`approval-strip` 规则不变；不写圆角、不新增选择器常量、不新增定时器。历史 0.36.23 文档保留旧方案 A 记录，不代表当前代码。
- **探针与断言**：新增 `scripts/probe-warning-orange.mjs`：D15/L15 校验三按钮均 warning-primary、橙字/填充/5px 光晕，次级中性，其他弹窗 primary=action-accent；DWithComposer 证明三处仍命中而 other 弹窗 primary control=null；0/20/30/60/100 校验 fill cap17、ink96、橙字始终保留、100% 标记清除并恢复原生。更新 `probe-approval.mjs`：15% 深 allow fill#ff9c55@16% / 浅 fill#9a3412@10%，20/30/35 warmA=24/24、13/20/23，全部橙字；check.mjs 1568→1571（3 条新增/改写：范围根节点、token/上限、warning-primary 规则、approval B 规则、旧 A 变量移除等归并）。变异 M400–M410 全部 CAUGHT：橙字常量改值、warning 返回 action-accent、approval allow 误归 warning、三个上限/gain 改值、warning 5px→8px、approval 填充误用旧 `--easy-ctl-approval-a`、删 inConfirmDialog 门控、warning 字色误用 accent-fg；M407/M410 因原锚点跨规则重复，改为在 warning 规则块内唯一替换后验证。运行态输出为隔离夹具证据，真机重载/实际弹窗仍待用户验收。

### 0.36.23：审批面板「允许」确认档（方案 A）

- **宿主契约**：`dsh-client-ui-approval/src/client/ApprovalCard.tsx` 根节点 `[data-approval-key]`，单子节点为卡片，卡片第一个子节点为警告条；allow 是 primitives `Button variant="primary"`，reject 是 `variant="outline"`。`index.ts` 把 `ApprovalPanel` 注册到 `conversation.composer`（priority 1，pendingInteraction 时接管），原 composer input 被替换；既有 P1-1 action 层在无 composer input 时会按 `pluginPage` 给 allow `action-accent` 15%，这就是用户看到的现状。
- **识别**：`approvalSurfaceKind(el)` 仅用结构选择器 `[data-approval-key] > :first-child`（`approval-card`）与 `> :first-child > :first-child`（`approval-strip`）；`actionControlKind` 中 `el.closest("[data-approval-key]") !== null && ACTION_ACCENT_PATTERN.test(cls)` → `approval-allow`。扫描顺序：switch → approvalSurface → action（门控 `work.pluginPage === true || inApproval`）→ trigger → 通用表面。`markSurface` 加 `approvalSurfaceKind(el) !== null` 守卫；写入复用 `markActionControl`（同一 `CONTROL_ATTR`，释放循环自动清理）。
- **运行时 token**：`CONTROL_APPROVAL_GAIN = 3.3`、`CONTROL_APPROVAL_CARD_GAIN = 4.8`；`applyUiAlpha()` 写 `--easy-ctl-approval-a`、`--easy-ctl-approval-card-a`、`--easy-ctl-approval-fg`。approval-fg 以**有效** `approvalA` 对比 accent 阈值（深45/浅60），所以 15%→approvalA 50：dark inverse / light primary；20%→66：dark inverse / light inverse；30%→99；35%→100；0%→0。card alpha：15→72、20→96、25→100；100% 时 gate off 不使用。运行时变量白名单已加入三个新 token。
- **CSS**：allow `brand-primary var(--easy-ctl-approval-a)` 填充 + brand ink42 keyline + 8px brand halo；color `var(--easy-ctl-approval-fg, var(--dsw-alias-label-primary))`。card fill `--dsw-specific-input-major var(--easy-ctl-approval-card-a,72%)` + `backdrop-filter: blur(8px)`（含 -webkit 前缀），无 radius 声明；strip fill `state-warn-primary calc(var(--easy-ctl-ink-a,0%) * 0.34)`（15→42×0.34=14.28%），无 radius。reject 仍由普通 action 规则（label-secondary 15%+hairline）处理。无通用 `--easy-ctl-boost`。
- **探针** `scripts/probe-approval.mjs`：真实 bundle + 宿主标记 DOM 深/浅 token。主渲染 dark15、light15、dark15+composer、dark0/20/30/35/100、light20/30。断言 computed background/color/shadow/radius/backdropFilter/control/surface/inlineBg、变量读数、composer 场景下卡外普通 primary 不被标记。输出 `APPROVAL PROBE OK`。`--shot-dark/--shot-light` 出最终 raw 截图（`D:\My AI\DSH_Arstra\easy-style-approval-final-*.png`），与方案 A 预览一致。
- **离线与变异**：check.mjs 1562→1568（6 条：三规则、有效档 token/8px/fg、卡/条 token 且无 radius、结构识别、扫描顺序与 markSurface 守卫、无 boost/无 radius）。旧 applyUiAlpha 切片 1800→2600 字节。变异 M300–M307 全红：allow 退回 `--easy-ui-a`、返回 `action-accent`、gain 改 2.3、approval-fg 错用原始 value、删 markSurface 守卫、删 inApproval 门控、卡规则加 radius12、strip 系数改0.5。真机重载/实际审批弹窗验收仍待用户；未改发布状态与版本号（本地仍 0.36.23）。

### 相比旧版清宵精简了什么

| 处理 | 项 | 原因 |
|---|---|---|
| 删除 | 玉色调色板 | 唯一会改写 `--dsw-*` 的开关，默认关闭，且与壁纸/配色插件抢同一批变量 |
| 删除 | 焦点环 | 与宿主自带焦点环叠成两层，视觉增益很小，还容易看起来像 bug —— **0.36.18 已回补**：改为替换宿主描边（outline: none），不再是两层 |
| 删除 | 侧栏细节 | 内阴影 + 底金线，与「选中会话强化」重复，肉眼几乎不可辨 |
| 删除 | 出剑提示 | 悬停浮出的「出剑 ⏎」小标签，看懂一次后再无信息量 —— **0.36.18 已回补**：默认关闭，且剑光做成牌面内部的一层，不再单独占位 |
| 删除 | 统计条 | 只是两端各加一对尖括号 |
| 删除 | 读数牌 4 皮肤 / 3 内容模式 / 不透明度 / X·Y 偏移 | 24 个配置项换一个出现 3 秒的元素 |
| 简化 | 读数牌的多段结构（色标 + 数值 + 倍率边框） | 收成一个只有百分比的极简气泡，尺寸随缩放同步 |
| 移交中心 | 消息自动贴底 | 纯滚动行为，与配色无关 |

## 加一个新风格

1. 复制 `lib/client.qingxiao.js`，改名 `lib/client.<id>.js`。
2. 改这个文件顶部的 `PACK_ID`、`GROUPS`、`TOGGLES`、`SLIDERS`、`FIELDS`，以及 `identityCss()`
   里的调色板和规则。**规则一律用 `api.guard(key, selector)` 拼**，这样开关能即时生效，
   两个样式包也不会在同名类上打架。
3. 节点统一打 `data-easy-fx`（卸载时中心会扫掉），会动的元素再加 `data-easy-motion`
   （共享的「减弱动态效果」护栏会关掉它）。
4. 在 `lib/client.js` 的 `PACK_ROSTER` 加一行：

```js
{
  id: "changli",
  name: "长离",
  en: "CHANGLI",
  tagline: "……",
  swatches: ["#e2563f", "#f2a25c", "#1b1416", "#d9b46a"],
  chunk: "./client.changli.js"
}
```

5. 新分片只要放在 `lib/` 下就会被 `package.json` 的 `files` 里的 `lib` 覆盖，不需要改动清单。
   若你把样式包放到别的目录，才需要把它加进 `files`。

中心的其它代码一行都不用改。风格卡片、切换、开关 / 滑杆 / 文本框渲染、搜索、迁移都会自动覆盖它。

### 加风格之前：先在「默认」里验收

这是这个插件走过的弯路，写下来免得再走一次：**先切到「默认」把全局层调通，再加风格。**

两层叠在一起时，看到的任何一个毛病都分不清是中心还是样式包。分两步走，
每一步都只有一个变量在动。

加完之后跑 `npm run check`。它会验证新包的导出契约、分组完整性、开关门控的每一个
逗号分支、卸载对称性，以及**新包没有把中心弄脏**（中心规则里出现风格色值会直接失败）。

### 样式包必须导出的字段

```js
exports.id        // 必须和 PACK_ROSTER 的 id 一致，中心会校验
exports.name      // 中文名
exports.en        // 英文名
exports.tagline   // 一句设定
exports.swatches  // 4 个色值，卡片上的色板
exports.groups    // [{ id, label, en, note }]
exports.toggles   // [{ key, group, label, en, def, desc }]                 开关
exports.sliders   // [{ key, group, label, en, def, min, max, step, unit, desc, format? }]
exports.fields    // [{ key, group, label, en, def, maxLength, placeholder, desc }]
exports.mount     // (api, host) => disposer
```

`sliders` 与 `fields` 都是可选的。声明之后，中心会把这个滑杆 / 文本框渲染进
对应的分组里，与开关并排，不需要样式包写任何设置页代码。

### 中心会替样式包兜住的两件事

- **开关门控**：`api.guard(key, selector)` 支持逗号分隔的多选择器，**每一条**分支都会带上
  风格作用域和开关门控。所以 `api.guard("scrollbar", "::selection")` 是安全的，
  关掉开关时两条分支一起失效。
- **卸载清扫**：`mount()` 里创建的任何节点只要带 `data-easy-fx`，风格切走或插件卸载时中心
  都会扫掉；样式表带 `data-easy-pack-style` 同理。样式包自己的 disposer 忘了清理也不会残留。

### 已知的样式包限制

- 设置页的其余界面文案（区块标题、按钮、提示）由中心固定，样式包只提供自己的分组名、开关标题与说明。

`api` 提供：

| 方法 | 用途 |
|---|---|
| `api.get(key)` | 读当前风格某个开关 |
| `api.set(key, value)` | 写开关（会持久化并广播） |
| `api.value(key)` | 读滑杆或文本框的当前值 |
| `api.setValue(key, kind, value)` | 写滑杆 / 文本框，`kind` 为 `"slider"` 或 `"field"` |
| `api.guard(key, selector)` | 拼出带开关门控的选择器 |
| `api.subscribe(fn)` | 订阅中心与样式包的设置变化 |
| `api.effect(fn)` | 注册子资源，卸载时自动清理 |
| `api.notify()` | 手动触发一次重绘 |
| `api.isActive()` | 当前风格是否是本包 |
| `api.working()` | 宿主当前是否在生成（由中心轮询，不要自己再查 `_pending`） |

## 配色契约：`--easy-*`

变量分两类，**区别很重要**：

**骨架 token（中心保证提供，风格可覆盖）** — 中心自己的每一条规则都用这些画，
所以样式包覆盖取值就能把整个设置页重新上色，不用改任何规则：

```
--easy-ink --easy-panel --easy-panel-2 --easy-line --easy-line-strong
--easy-fill-1 --easy-fill-2 --easy-danger
--easy-accent --easy-accent-3
--easy-text --easy-text-dim --easy-paper
--easy-mono
--easy-zoom-sidebar --easy-zoom-rightbar --easy-zoom-chat
--easy-zoom-settings --easy-zoom-account
```

（共 19 个。`--easy-accent-2`、`--easy-accent-soft`、`--easy-glow` 随旧的装饰读数牌一起
删掉了；`--easy-cut` 与 `--easy-serif` 随设置页改回宿主排版一起删掉了——切角与衬线
正是让它「不像 DSH」的两项。）

**风格私有 token（中心从不读）** — 样式包给自己调色板起名字用，避免把十六进制色
散落在规则里，也避免第二个风格误继承第一个风格的颜色：

```
清宵：  --easy-cyan --easy-cyan-lt --easy-cyan-lt2 --easy-cyan-dk --easy-cyan-dk2
        --easy-jade --easy-jade-dk --easy-gold --easy-gold-lt --easy-blossom
        --easy-well --easy-well-2 --easy-danger-strong
        --easy-display  （楷体展示字体栈，断网回退系统字体）

赛博朋克：--easy-cyan --easy-yellow --easy-magenta --easy-amber --easy-green --easy-slate
        --easy-display  （MiSans 接管后的展示字体栈，断网时回退系统无衬线）
        --cp-plate      （底板渐变，由「底板不透明度」滑杆实时写入，0% 时移除）

面板底板（0.36.31 起，清宵 / 赛博朋克 / 冰皇各自在 body[data-easy-pack] 作用域提供，
浅色兜底复用同名变量）：--easy-surface-base --easy-surface-plate --easy-surface-menu-plate

统一文字色（五个包共用同名 token，色相随本包，WCAG 相对亮度固定）：
        --easy-code-ink     （对话区代码文字与行内代码，相对亮度 0.50）
        --easy-empty-ink    （空状态文案空行，相对亮度 0.25，不透明）
```

两个包的私有 token 有意不重名：`--easy-cyan` 在两个包里的取值不同（清宵是 `#7fe3f0`
的青玉，赛博朋克是 `#00f0ff` 的霓虹青），但谁也不会读到对方的值——`data-easy-pack`
作用域把它们隔开了。真正跨包共享的只有骨架 token。

清宵覆盖了 19 个骨架 token 中的 14 个（除五个 `zoom-*` 外的全部），其余 5 个
（`zoom-sidebar / zoom-rightbar / zoom-chat / zoom-settings / zoom-account`）由中心按滑杆直接写入——
这正是「换风格不必重画设置页」的原因。赛博朋克把同一批 14 个也覆盖了，取值完全不同。

### 设置页排版为什么是「素」的

设置页现在跟宿主一致：继承无衬线字体、`font-size` 用 14/13/12px 三档、没有字距放大、
没有全大写眉标、控件用 `border-radius` + 宿主的 superellipse 圆角而不是切角，
行距也照宿主那套 `padding: 16px 0` + 0.5px 细线。

### `[class*='_frame']` 是个陷阱

DSH 的类名带哈希前缀（`mP3x-q_frame`），所以只能靠子串匹配。但 `_frame` 这个子串
在这套构建里有 **11 个**不同的类：应用外框、聊天、附件、子代理、文档预览各有一个。
于是 `[class*='_frame']` 会同时命中一堆嵌套面板——

- 「剑气横扫」原本画在每一层面板的顶部，看起来是对话区上横着一条光，而不是窗口边缘的剑光；
- 左侧栏缩放的 `grid-template-columns` 改写也会落到这些面板上。

正确做法是用 `[class*='_frame']:has(> [class*='_sidebarCol'])` 锁定外框：`_sidebarCol`
在全库中只有 `mP3x-q_` 一个前缀、并且只作为外框的直接子元素出现，所以这个组合在
任何仍有三栏外壳的构建里都是唯一的，也不必写死哈希。

还有一处不能忘：Windows 桌面版的宿主自己占了 `.frame::before` 画标题栏。剑气若也
用 `.frame::before`，后写的规则会**替换**掉标题栏背景。所以剑气的伪元素挂在 `#root` 上，
设置 `.frame::before` 的位置留给宿主。`scripts/probe-sweep.mjs` 把这两件事一起守着。

这是刻意选的：这些页属于 DSH，不属于某个风格。**风格可以有自己的排版**——清宵仍然
在它的身份层里用宋体（`--qx-serif`），但那是样式包的事，中心不替它决定。

**骨架的默认值本身指向 DSH 的系统 token**（`--dsw-alias-bg-layer-2`、`--dsw-alias-label-primary`
等）。这不是实现细节，而是「默认」外观正确的关键：不加载样式包时，设置页直接由 DSH 自己的
语义色与本机字体渲染，浅色主题、用户自定义字体、强调色都会跟着走，而不是我手混的一套中性色。

> **写在 `body` 上，不是 `:root`。** 自定义属性的 `var()` 在**声明它的那个元素**上求值。
> 这套 DSH 把所有 `--dsw-alias-*` 定义在 `body`（`design-platform.css`），所以骨架若写在
> `:root`，那些名字在 `:root` 上还不存在，**每一个兜底值都会赢**——等于这层适配完全没生效，
> 而且看代码看不出来。实测验证过这一点，`scripts/probe-tokens.mjs` 就是那个验证：
> 它把真实骨架放进无头浏览器，分别在浅色/深色下读回计算值，确认宿主值胜出、三档文字层级
> 仍然分离。`npm run check` 会连带跑它（没有 Chromium 时自动跳过）。

清单在 `lib/client.js` 的 `SKELETON_TOKENS`，并以 `exports.skeletonTokens` 导出。
`npm run check` 会双向校验：中心引用了骨架里没定义的变量 → 失败；骨架定义了却没
列进契约 → 失败；**任何风格调色板的色值出现在中心自己的规则里 → 失败**。
最后这条是硬护栏：它保证「默认」状态下不会残留某个风格的颜色。

## 与动态壁纸并存

清宵的「宣纸底纹」原本是一层不透明的深色底板。壁纸引擎把壁纸画在 z-index -2，
并且会给 `<html>` 写一个背景色——一旦 `<html>` 有了背景色，`<body>` 的背景就不再
传播到画布，于是清宵这层底板会作为普通元素**盖在壁纸上面**，壁纸就被整片挡住了。

现在底板改由 `--qx-paper-plate` 变量驱动，每一档渐变的 alpha 都乘以「底纹不透明度」：

- **100%**：原样（不透明的墨青底）。
- **20–40%**：壁纸透出来，同时保住墨青调子。
- **0%**：完全不画底板，壁纸逐像素可见。

滑杆在 **设置 → 简单风格 → 底座层 → 底纹不透明度**，**默认 0%**（v0.25.0 之前默认 30%），
所以新装用户第一眼看到的是壁纸或原生背景。关掉「宣纸底纹」开关效果等同于 0%。

### 赛博朋克踩了同一个坑（v0.6.1 引入，v0.6.2 修复）

从原插件移植时，我按「需要一层近黑底色」的判断手工补了这样一条规则：

```css
/* 错的写法 */
body { background-image: linear-gradient(180deg, rgba(5,7,13,0.96), …); }
```

它没有任何门控、色值硬编码、也不读变量——于是赛博朋克整套下来，壁纸**完全消失且无法关掉**。
原插件其实没有这条规则：那套近黑底来自它早已被移除的主题令牌层，我不该以这个方式补回来。

修正后与清宵同构：

```css
/* 对的写法 */
g("plate", "body") { background-image: var(--cp-plate, none); background-attachment: fixed; }
```

- 开关 **夜之城底板**（`plate`，默认开）
- 滑杆 **底板不透明度**（`plateOpacity`，0–100%，5% 一档，**默认 0%**，v0.25.0 之前默认 30%）
- 0% 时直接 `removeProperty`，不画「全透明底板」，壁纸逐像素保留

两套底板互不干扰：`--qx-paper-plate` 与 `--cp-plate` 各自只在
`body[data-easy-pack="…"]` 作用域内生效，切换风格时变量随卸载清掉。

`scripts/probe-plate.mjs` 在真实引擎里量这条契约。它用红→绿对角线渐变当壁纸，
采样窗口中心像素：

| 状态 | 中心像素 | 判定 |
|---|---|---|
| 底板 100% | `rgb(15,16,24)` | 壁纸被遮住 |
| 底板 50% | `rgb(78,63,15)` | 半透，壁纸透出 |
| 底板 0% | `rgb(141,111,8)` | 壁纸原样 |
| 开关关闭 | `rgb(141,111,8)` | 壁纸原样 |

> 这个探针自己先出过一次错：截图和 `--dump-dom` 分两次启动浏览器，两次渲染不一定
> 一致，结果四种状态量出同一个像素。现在两者在同一次调用里完成，并且额外把计算值
> 与像素交叉校验——只测其中一边都会漏掉这类harness 缺陷。


## 缩放提示出现在哪里

缩放提示属于**中心**的「全局布局 → 缩放提示」，出现在左栏中部偏下、
右侧面板中部偏下、输入框正上方三处。提示的 `z-index` 是 `2147483645`：右侧栏会被浮层插件
（如余额挂件，约 `2147483600`）压住，所以提示必须排在它们之上。

> v0.5.1 之后，样式包不再往页面上叠任何常驻浮层：状态标语、清宵箴言与时辰读数随
> 「浮层 HUD」整组一起移除。v0.5.5 又撤掉了最后一块临时浮层——入境转场。至此样式包
> 完全不往页面上追加节点，只追加样式表，所以这个 `z-index` 只跟第三方插件比较高低。

## 安装

```
Plugins → Add plugin → 选择本地插件目录（开发时链接本仓库）
```

装好之后在 **设置 → 简单风格** 里选风格、调布局。

## 五个分页签

v0.9.0 之前整个控制台是一列往下滚的；风格包、布局、系统优化和当前风格自己的开关叠在一起，
想改一项要滚过十来个无关区块。现在拆成五个分页签（搜索时强制显示全部，否则命中会藏在
看不见的那一页里）：

| 分页签 | 回答的问题 | 内容 |
|---|---|---|
| 全局设置 | 界面怎么排 | 分栏缩放、Ctrl+滚轮、全局布局（贴底、对话高度、留白高度、界面不透明度）、缩放提示、系统优化 |
| 风格包 | 长什么样 | 风格卡片 + 当前风格自己的开关 / 滑杆 / 文本框 |
| 壁纸 | 放哪个文件 | 文件夹、扫描结果、轮播列表、切换间隔与过渡 |
| 播放 | 怎么画、怎么放 | 壁纸外观、填充与位置、播放与性能、声音 |
| 个性化 | 我的阅读偏好 | 自定义思考、界面自定义（可读性增强） |

这条划分依据的是同一个问题：**壁纸回答「哪个文件」，播放回答「怎么画」**。所以
「壁纸外观」「填充与位置」从壁纸页移到了播放页——它们是关于渲染的，不是关于选择文件的。

## 壁纸与轮播

壁纸不是主题的一部分，它自己是一套子系统：文件夹扫描、资源库、轮播列表、过渡效果、
播放控制、声音，各自独立。

### 轮播列表

列表存的是**名字**（`origin:name`），不是 token。token 由路径派生，重新扫描就变，
存 token 的列表在下次扫描后必然全部失联。

新建列表的流程是 v0.12.0 改的：原来编辑器里有「间隔 / 推进 / 顺序」三个下拉，
但那些都是**列表级覆盖**，在列表还没建出来时设它们等于给一个不存在的对象调参。
现在新建只做一件事——从壁纸库里点选，**点选的顺序就是播放顺序**，序号标在缩略图上。
建成之后再回到列表里调顺序、改名、改间隔。

这条背后有一个更隐蔽的修正：列表级的 `over`（间隔、过渡、时长）与全局配置是两份数据，
而界面原来只读全局那份，于是「这张列表设了 5 分钟」在标签上显示的是全局的 1 分钟。
现在所有标签和选项都读 `effectiveTuning(cfg, activeList)` —— 把列表覆盖层叠到全局之上
的那一个函数。写入仍然分两处，读取只有一个来源。

### 过渡

间隔、过渡方式、过渡时长压在一个紧凑区块里，标签写在控件同一行上：

```
切换间隔 1 分钟   [1分][5分][10分][15分][30分][1时][2时]
到点就换下一张。
过渡 交叉淡化     [硬切][淡化][叠化][缩放][滑动][擦除][光圈]
两张同时在场，旧画面淡出；时长 0.5–5 秒，0.1 秒一档。
过渡时长 1.5 秒   [————————●————————]
```

选「硬切」时「过渡时长」和「叠化底色」都变成 `disabled` 而不是消失——消失会让页面在
切换过渡方式时跳一下，用户刚点的那个位置就换成了别的东西。

### 缩略图只有一个渲染器

资源库网格和列表编辑器的选图池用的是同一个 `wallShot(entry)`：海报优先、视频回退到
`<video>` 元素、WEB 项目打标签、其余按图片画。两处各写一份的后果是同一张图在浏览器里
是一个样子、在编辑器里是另一个样子。

## 重置：一页，还是全部

五个页脚，每个只管自己那一页：

| 位置 | 重置什么 | 保留什么 |
|---|---|---|
| 壁纸页脚 | 壁纸开关、轮播、过渡 | 文件夹路径、自建列表、外观 |
| 播放页脚 | 外观、位置、播放、触发、声音 | 壁纸开关、轮播、文件夹 |
| 全局设置页脚 | 缩放、贴底、缩放提示 | 系统优化、风格、壁纸 |
| 风格包页脚 | 当前那个风格的开关 | 不切换风格，其他风格原样 |
| 个性化页脚 | 可读性增强、自定义思考 | 风格、壁纸、全局布局 |

**为什么页脚要写明范围**：这些按钮一次点击就执行，没有二次确认（弹窗比一次误点更烦）。
所以左边那句话是唯一的护栏，它不是装饰。

**顶部那个按钮是另一回事。** 它叫「全部重置」，做的是**回出厂**：五个分页签回到默认，
并且**删除**文件夹路径、轮播列表、扫描缓存，风格回到清宵。它也是整个控制台里唯一
需要点两次的控件——四秒内再点一次才执行，Esc 取消，按钮宽度锁死 88px 防止搜索框横向抖动。

这里有一处刻意的**不对称**：页脚保留文件夹路径和自建列表，全部重置删掉它们。
因为一条手打的路径不是「偏好」，删掉就等于毁掉唯一一份副本；而「全部重置」的意思正是
连这些一起清空。

重置用的是**作用域表**，不是硬编码的键列表：

```js
WALL_TAB_SCOPE = { wallpaper: [...], playback: [...] }
HUB_TAB_SCOPE  = { global: [...] }
```

两张表都是从默认值表派生的，并且有一条断言要求**每个键恰好落在某一页的作用域或
keep-list 里一次**。漏掉一个键的后果是两个按钮同时跳过它——页面上看不出来，
只有下次发现「恢复默认之后这项还是老样子」才会怀疑。

## 缩放提示只有一行

v0.14.0 把「全局设置 → 缩放提示」压到只剩一个开关。原来的小标题、位置脚注
（左栏中部偏下 / 右侧面板中部偏下 / 输入框正上方）以及「提示大小」「提示停留」两个滑块
全部移除，省下约 106px。

**两个被藏起来的键没有删，而是移出了页作用域。** `badgeScale`（150%）和 `badgeHold`（3 秒）
仍然存在，运行时仍然读；但它们现在没有控件能改，所以也**不属于任何一页的重置范围**。
留着会让「恢复默认」重写两个用户看不见、也改不了的数字——一次没有可见起因的改动。

提示本身仍然是三处极简气泡、`z-index: 2147483645`、字号随当前缩放同步变化。

## 声音

「播放视频声音」开关与音量滑块在**播放**页。音量 0–100%，1% 一档，默认 0——因为开关
默认关闭，一个从 50 开始的滑块是用户从没选过的值。

**滑块常驻，关闭时禁用，不随开关消失。** 一个会凭空出现和消失的行会让页面在指针下面跳动；
灰着则明确地说「这里有音量，只是声音没开」。

**打开开关时，如果音量恰好是 0，会自动抬到 100。** 只认精确的 0：0% 在开声音的场景下
等于静音，而静音有专门的开关，所以 0 天然可以当「从未设置」的哨兵，不需要额外的标志位。
副作用是主动调到 0 再关再开会被推到 100 —— 这是可预测的，隐藏标志位不是。

**上限是 100，不是 200。** `HTMLMediaElement.volume` 规范上限就是 1.0，超过的部分会被
静默吃掉。真要 200% 必须接 Web Audio（`createMediaElementSource` 每个元素只能调一次、
挂起的 context 需要手势恢复、多一层失败点），为一个没人要的余量不值得。滑块不承诺它做不到的事。

## 个性化：界面自定义

v0.14.0 把这一页从四行「未建设」占位换成了真功能。**旧占位没有任何存储状态**，
所以这次替换没有迁移负担——四行都是不可交互的，从来没有产生过键。

### 默认值就是「不注入任何规则」

六个开关：阴影、加粗、描边、发光、字间距、行间距。它们全部挂在
`body[data-easy-read="on"]` 上，全关时属性是 `off`，那些规则一条都不生效。

**为什么基准是 null 而不是一个数字**：宿主没有把这些属性暴露成 token
（`--dsw-alias-*` 里没有 `letter-spacing`），而 `getComputedStyle` 是**逐元素**的答案——
标题 600、正文 400、代码等宽——根本不存在一个「全界面字重」可读；何况用户改了 DSH
字号或换了主题，读到的基准立刻过期。

所以：

```
letter: null  →  不注入（= 系统原生）
letter: 0.5   →  letter-spacing: 0.5px !important
```

`null` 而不是 `0`。`0` 是一个**值**，它会让所有文字强制无间距，那是对原生的覆盖，不是原生。

### 五个参数怎么换算

| 参数 | 存储 | 到 CSS |
|---|---|---|
| 阴影 颜色 / 不透明度 | `#rrggbb` / 0–100 | rgba，alpha = 不透明度 ÷ 100 |
| 阴影 模糊度 | 0–100 | ×0.4 → 0–40px（默认 15 → 6px） |
| 阴影 距离 / 角度 | 0–20px / −180–180° | `dx = d·cos θ`，`dy = −d·sin θ` |
| 描边 颜色 / 不透明度 / 粗细 | `#rrggbb` / 0–100 / 0–100 | rgba；粗细 ×0.03 → 0–3px（默认 15 → 0.45px） |
| 发光 颜色 / 强度 / 范围 | `#rrggbb` / 0–100 / 0–100 | alpha = 强度 ÷ 100；范围 ×0.4 → 模糊半径 |

初值：阴影 黑 / 90% / 15% / 5px / −45°；描边 黑 / 100% / 15；发光 白 / 30 / 20。

**角度那条容易写反。** CSS 的 y 轴向下，所以正角度（向上）必须**取负的正弦**。
默认 −45° 因此把影子放在右下——左上打光的观感。这条单独有断言。

### 折叠、实时预览、保存生效

三个参数组默认折叠，但**关着也能展开调参**：先调好再开，效果一次到位；反过来会先闪一下默认值。

生效时机分三种，必须分开：

| 控件 | 时机 |
|---|---|
| 六个开关 | 立即 |
| 颜色与全部参数滑块 | 立即（拖动就能看见） |
| 字间距 / 行间距的**三角块** | 立即 |
| 字间距 / 行间距的**手填数值** | 点「保存」才生效 |

手填那个的草稿态是这样的：

```
输入      → 只写草稿，不写配置、不注入样式
三角块    → 立即提交（并清空草稿）
Enter     → 相当于保存
Esc       → 丢弃草稿
失焦      → 保留草稿（用户可能只是去切窗口看一眼）
```

保存按钮只在草稿与已保存值不同时才出现，否则页面上永远挂着一个用不上的灰按钮。

边界：字间距 −2 ~ +10（0.1 步进），行间距 −10 ~ +20（0.5 步进）。空值、非数字、越界都标红
且不提交。`clampNumber` 顺手做了 `toFixed(3)`，否则 0.1 步进会产出 `0.30000000000000004`
送进 CSS 和输入框。

### 代码块与输入框不受影响

字间距会让代码缩进错位，行高会让 textarea 的光标与文字错行。豁免名单：

```
pre, code, kbd, samp, textarea, [contenteditable], [class*='monaco']
```

**要写两遍。** 一遍从通用规则里 `:not()` 排除，一遍显式归零——因为 `text-shadow` 会从祖先
继承下来，只排除元素本身不够。

### 加粗是 600，不是 700

全部 700 会让标题与正文的层级消失。600 仍然明显更重，但宿主原本的 600（标题）/ 400（正文）
之间还留着一档差。这是有意偏离「所有文字加粗」的字面要求。

## 个性化：自定义思考

对话区运行中状态那一条：一个图标加一句话（`深度求索中，用时 12 秒 ···`）。
两个区块从上到下是**思考图案 → 思考文案**。

两半**各自独立**：各自有一个下拉选自己的包，各自有一个 `activeId`，各自决定自己什么时候
切回系统原生。选图案不会动文案，选文案也不会动图案。

### 曾经的「思考方案」层（v0.16.0 移除）

0.14.0–0.15.x 在两者之上还有一层「思考方案」：一条记录把某个图案包和某个文案包绑成一套，
下拉一次就整套切换。**0.16.0 按需求删掉了它。**

删得掉的原因：运行态从来没读过方案。`applyThinkIcon()` / `applyThinkCopy()` / `paintThinkCopy()`
/ `applyThink()` / `startThinkWatch()` 读的都是 `resolved.pattern` 和 `resolved.copy`，
`resolved.plan` 的每一处用法都在 `ThinkPanel` 的 JSX 里。

**代价说清楚**：命名组合没有了。切回以前用过的某套组合要点两次下拉，而不是一次。
这是删除方案的直接后果，不是 bug。

**存量数据会被迁移**：升级时读一次 `easy-think-plans`，把当前生效那套方案的两个绑定
写进各自的 `activeId`，然后删掉这个键。不迁移的话升级瞬间图案和文案会一起变回原生——
正是这个功能反复修过十几次的那类故障。迁移只搬「还能解析到」的绑定，悬空的一律留空（落到原生）。

### 「系统原生」是一条真实记录

两个记录（图案包 / 文案包）里各有一条 `id: "native", native: true` 的条目，**不可删除**。

这是整个设计的支点：如果原生等于「没有包被选中」，它就没有可点的地方，
「随时切回系统原生」也就没有落点。

而且**永远由代码重建、不信任存储**——一个被伪造出 `items` 的 native 记录会让「原生」不再是原生。

### 内置默认：鲸鱼娘思考与十条个性文案

两个包存储都额外内置一个由代码重建的只读包：图案 `builtin_whale_girl_pattern`（名称「鲸鱼娘思考」，单张打包 GIF `assets/think-whale-girl.gif`，由宿主 `/easy/thinking/whale-girl.gif` 提供），文案 `builtin_whale_girl_copy`（名称「鲸鱼娘个性文案」，十行）。它们排在「系统原生」之后，用户可复制成自定义包再改，直接编辑或删除会被拒绝。

首次启动只在 `easy-think-patterns`、`easy-think-copies`、`easy-think-plans` 三键都不存在时，写入两条选中内置包的记录。任一旧记录存在就视为老用户：不改写原 `activeId`、不补写缺失的另一半，也不影响其选择「系统原生」。旧版全原生思考方案迁移后会把显式 native 记录落盘，避免下一次启动被误判为新用户。设置页「恢复默认」现在把两半选回内置鲸鱼娘，而非原生。

「忽略系统减动效」是宿主状态动画的内置行为：个性化记录里的 `motion` 始终归一化为 `true`，旧记录中的 `false` 被忽略，设置页不再显示该行。壁纸记录里的 `ignoreReducedMotion` 也是独立字段且固定开启：`WALL_DEFAULTS.ignoreReducedMotion` 为 `true`，`wallConfigFrom()` 在每个读取入口把旧记录中的 `false` 归一化为 `true`；播放页的「始终播放动态壁纸」切换行已移除。底层 `client.wallpaper.js` 仍保留按显式配置决定是否静止的通用能力，供独立调用与探针使用，插件运行时收到的配置始终为 `true`。

「个性化」页的顶层渲染顺序是 **自定义思考 → 界面自定义 → 页脚**。思考区内部保持 **思考图案 → 思考文案 → 文案效果增强**。

### 选择在读取时校验

`activeId` 指向一个不存在的包时，`normalizePackList()` 在**读取时**就把它折回 `"native"`。
另一个窗口删掉包、或者存储被手改，都不会留下「记录说选了 X、界面显示原生」这种无法解释的状态。

删包也在**同一笔写入**里清掉选择（`editPacks()` 的 delete 分支），所以磁盘上不会出现
指向已删包的 id。这是 0.15.10 在真实存储里发现的那个形态。

### 图案：怎么替换掉那只鲸鱼

宿主用 `mask` 把动画贴图裁成鲸鱼形状。替换要做两件事：清掉 `mask`，否则自定义图会被
鲸鱼轮廓裁切；隐藏静态 SVG 兜底，否则它会在动画层下面一起出现。

**选择器不能钉住哈希类名。** 实测宿主构建里是 `V4vHZW_runningWhaleAnimated` 这种带哈希的名字，
下次发版就变。但 `data-chat-running` 是**稳定属性**，所以规则写成
`[data-chat-running] [class*="runningWhaleAnimated"]`——和插件一直在用的
`[class*='_frame']` 是同一套手法。

**尺寸 16–72px 与宿主的 28px 行高冲突。** 宿主 `.runningContent` 是 `height: calc(28px + …)`，
`.runningIcon` 还带 `contain: strict; overflow: hidden`，超过约 24px 就会被裁掉。
所以同时把 `.runningContent` 改成 `height: auto`：行会随图标长高，代价是对话区那一行的高度
不再是常数。

四档（24 / 32 / 40 / 48）与无级滑块是**同一个值**：点「中 32」等于把滑块设到 32。
默认 36 **故意不是四档之一**，所以默认状态下四档都不高亮——这不是 bug。

### 图片不放在 localStorage

一张 20MB 的图放不进 5–10MB 的配额，base64 还要再膨胀 33%。改用 **IndexedDB 存 blob** +
`URL.createObjectURL`。

代价是每次启动都要重建 URL（blob URL 不跨刷新），所以 `loadThinkImages()` 在挂载时
无条件跑一次，读到 blob 之后才可能画出第一帧。

格式校验**读文件自己的 `type`，不看扩展名**：一个 `.png` 其实是 JPEG 的话，浏览器已经嗅探出来了。
上限 20MB（`> 20×1024×1024` 拒绝，恰好等于允许），一个包最多 60 张。

### 文案：只能改 DOM

宿主渲染的是一个整文本节点 `深度求索中，用时 12 秒 ···`，CSS 拆不开里面的计时。
所以用 `MutationObserver` 改写，**并且从宿主输出里截出计时段**——按第一个逗号切，
后半段原样保留。

这样插件从不需要重新实现 `formatRunDuration`：宿主把「12 秒」换成「1 分 3 秒」也照样工作。

改自己的写入会触发自己的 observer，所以写入期间置 `thinkWriting` 跳过一轮。
屏幕阅读器用的那个 `visuallyHidden` 的 `role="status"` 节点**保持原生**——
让它每秒播报一遍是噪音。

切换间隔默认图案 3 秒、文案 8 秒（可调 1–60 秒）。原生文案是静态的，没有可参照的播放速度，
所以这是个新决定。

## 配置存在哪

| 内容 | 位置 |
|---|---|
| 布局、缩放、缩放提示开关、当前风格 | `localStorage["easy-cfg"]` |
| 当前分页签 | `localStorage["easy-tab"]` |
| 每个风格自己的开关 / 滑杆 / 文本框 | `localStorage["easy-pack-<id>"]` |
| 壁纸的全部设置 | `localStorage["easy-wallpaper"]` |
| 文件夹扫描缓存 | `localStorage["easy-wallpaper-list"]` |
| Wallpaper Engine 扫描缓存 | `localStorage["easy-wallpaper-we"]` |
| 已从壁纸库移除的条目 | `localStorage["easy-wallpaper-hidden"]` |
| 轮播列表 | `localStorage["easy-wallpaper-rotations"]` |
| 可读性增强 + 图案尺寸 | `localStorage["easy-personal"]` |
| 图案包 / 文案包（含各自的选择） | `localStorage["easy-think-patterns" / "-copies"]` |
| 图案包的图片本体 | IndexedDB `easy-think-images` |
| 开机自启 / 最大化状态 | `$DSH_HOME/easy/system.json` |

从旧版 `dsh-qingxiao-style` 升级时，`localStorage["qingxiao-cfg"]` 里仍然有效的值会
**自动迁移一次**（缩放、缩放提示、开关），旧键本身不动。

## 版本记录

发布与迭代历史见 [CHANGELOG.md](CHANGELOG.md)。

## 验收

```
npm run check
```

**1. 离线契约检查**（1629 条断言，不需要浏览器）：加载真实的四个 chunk，在 DOM stub 上
断言样式包导出契约、分组与开关完整性、`api.guard` 的每一个逗号分支、token 契约的双向一致、
卸载对称性、README 与代码的计数一致、五种重置作用域恰好覆盖每个键一次、
以及**中心规则里不含任何风格色值**。

它还会真的把「默认」点一遍：切换后 `data-easy-pack="none"`、风格样式表全部消失、
中心的缩放变量仍在写入。

**0.14.1 加了一条更硬的标准**：涉及注入样式表的断言，先把 `injectStyles()` 的那个数组
**求值成最终 CSS 文本**，再对产物做检查。原因是 v0.14.0 的三处 CSS 缺陷只查源码字符串
全都查不出来——其中一处破损选择器的开头恰好包含断言要找的子串。

**2. 运行时外观验证**（`probe-tokens.mjs`）：把真实骨架放进无头浏览器，在浅色与深色主题下
读回计算值，确认宿主 token 真的胜出、兜底值没有偷偷接管、三档文字层级仍然分得开。
这一步不能用读代码代替——`var()` 的求值位置是元素级的。

**3. 配色归还验证**（`probe-scheme.mjs`）：真实挂载清宵、再卸载，确认 `color-scheme` 与
`data-ds-dark-theme` 被**还原成用户的选择**而不是清空。

**4. 风格卡外观验证**（`probe-cards.mjs`）：把真实卡片 CSS 渲染进无头浏览器，读回计算后的
边框与内环。它验证两件事：当前风格的卡片**没有任何「使用中」字样**，以及悬停样式不会盖掉
当前风格的强调边。0.13.0 之后它还要确认那条 3px 竖条**没有移动任何文字**。

**5. 剑气作用域验证**（`probe-sweep.mjs`）：确认 4 个 `_frame` 元素里只有外框被选中、
剑气在 `#root::before` 上、而外框的 `::before` 留空给宿主的标题栏。

**6. 赛博朋克叠层验证**（`probe-cyberpunk.mjs`）：两个全屏层必须一个用 `::before`、
一个用 `::after`——写成同一个伪元素时后一条规则会**静默**替换前一条。

**7. 输入框宽度验证**（`probe-field.mjs`）：`width: 100%` 加内边距和边框而没有
`box-sizing: border-box` 时，控件会比行宽出 22px，右边缘越过面板边界。

**8. 底板像素验证**（`probe-plate.mjs`）：用红→绿对角线渐变当壁纸、采样窗口中心像素，
确认底纹确实盖在壁纸之上、并且关掉之后逐像素恢复。它同时守住两个方向——既不能盖不住，
也不能关不掉。

**9. 实机校验**（`check:live`，不包含在上面那条命令里）：连到运行中的 GUI，数真实 DOM 里
`_frame` 命中了几个。离线探针用的是按源码重建的结构，只有这一步能发现「选择器没错，
但类名变了」。需要 GUI 带 `--remote-debugging-port` 启动。

共 20 个探针，全部通过才算过。

### 中文文案是怎么被守住的

这个项目栽过两次。第一次：批量改名时用脚本整体重写文件，编码往返把十几处中文变成乱码，
而当时的断言全部通过——因为它们只检查代码结构，从没检查过字符本身。

现在的做法是**清单快照**：`scripts/cjk-inventory.json` 记下 bundle 里出现过的全部 CJK 字符，
断言要求「不得出现清单之外的 CJK 字符」。这条判据对编码损坏是精确的——GBK 误读一定会
替换成项目从没写过的字——而且不像黑名单那样会漏掉新情况。

快照有一个已知弱点，而且真的踩过：**它是从文件里生成的，文件坏了它也就坏了。** 所以生成
脚本自己盯两件事：

- **私用区字符**（U+E000–U+F8FF）。这类字符不可能被正常输入或由任何正常流程产生，出现即
  损坏，而且它不在 CJK 区间里，快照根本看不见它。
- **已知的误读形状**。一小串实际出现过的字符记录在脚本里（都是 GBK 误读的典型产物），出现即报警。

两者任一命中，`--write` 会**拒绝写入**，而不是把损坏变成基线。

代价是新增文案时要更新清单：

```
npm run check:cjk             # 报告差异，不改文件
npm run check:cjk -- --write   # 确认无误后写入快照
```

### README 自己也被守着一部分

`1629 条断言` 这个数字是断言的一部分：改测试数量必须同步开发文档，否则套件红。
这条规则的理由很实在——版本记录里写的每个数都被人读过，写错一次就要重新解释一遍。

但**文字内容本身没有护栏**。这一页曾经被一次 `Set-Content` 重写成 GBK 乱码：把 UTF-8 文件
当 cp936 读、再写回 UTF-8，一百多个字符落进 cp936 的未分配区而永久丢失。

从那之后有一条纪律：**含中文的文件不用 PowerShell 读写**，一律用编辑工具或 Node 脚本。


## 卸载

停用或移除 `ui-easy-style` 行即可。自 v0.23.0 起，关闭开机自启开关或执行清理会删除属于 DSH 的启动快捷方式；卸载插件前建议先在系统优化里关闭自启。

## 已知限制

- 所有选择器都绑在宿主 CSS-module 的类名前缀上（`_frame`、`_sidebarCol`、`_centerCol`、`_sessionRow`、
  `_composerSeat`、`_scrollBody`…）。DSH 升级改名后，设置页顶部会出现「这套 DSH 构建和主题
  对不上」的告警条，列出找不到的结构。探测只覆盖 **7 个常驻锚点**——也就是只要打开一个会话就
  一定在页面上的那些。
- **条件渲染的元素不能进那份清单。** 告警靠一次性静态 `querySelector` 判断，它分不清「被改名」
  和「此刻没渲染」。`_notice` 就踩过这个坑：输入框把它写成
  `notice?.level === 'info' && <div className={…notice}>`，没有 info 级通知时元素根本不在 DOM 里，
  于是每次干净启动都会误报一个「通知没找到」——功能其实好好的。现在这类锚点记录在
  `CONDITIONAL_ANCHORS` 里，只作文档用途，且有一条断言禁止它再混进必备清单。
- 开机自启与窗口最大化只支持 Windows 桌面版。
- **Ctrl + 滚轮会拦截浏览器自带的缩放**：在左侧栏、右侧面板、对话区这三块分栏上按 Ctrl 滚动，
  调整的是该分栏的主题缩放，不会触发浏览器整页缩放。需要整页缩放时请用浏览器菜单，或先把鼠标
  移出这三块分栏。
- 触控板双指捏合在 Chromium 里也会以 `ctrlKey` 的形式到达，因此捏合同样会被当作分栏缩放。


## 0.24.2 三项性能修复的回退边界

三项修复彼此独立：提交时按 A/B/C 分三次提交，就能用 `git revert` 单点回退任一项而保留其余两项。

- **A 对话界面热路径**（`lib/client.js`）：:485-566 的 `READ_CACHE`、`invalidateReadCache`、`touchReadCache` 与 `storage`/`focus` 失效监听；:1457-1495 的 `frameRow`/`frameRoot`/`frameText` 帧内记忆；:1983-2021 的 `splitPresence`、`FLUSH_SEEN`、`unchangedSincePaint`；`flush` 里的签名提前返回。
  断言：`the flush skips a frame that changed nothing`、`the flush signature covers a rebuilt label`、`a config read is served from the cache`、`the row lookup is memoised for the paint`、`the label lookup is memoised for the paint`、`a row that lost its marker is dropped`、`the row is picked up again once it is marker-carrying`、`a detached row is dropped from the memo`、`an absent row reads as null, not as stale`。
- **B 周期采样**（`lib/client.js`）：:1679 起的 `thinkDiag` 不再调用 `getComputedStyle` 与 `getBoundingClientRect`；:1851 起的 `startThinkWatch` 改成 1 Hz 计时、`document.hidden` 时直接返回，并删除 `tickCount`。
  断言：`the diagnostic no longer forces layout`、`the watch loop is an idle-aware one-second tick`、`the watch loop snapshots only on a running row`、`the watch loop keeps no tick counter at all`。
- **C 拖动滑杆**（`lib/client.js`）：:2499-2730 的 `personalLive`、`draftPersonal`、`setLivePersonal`、`commitPersonal`、`installPersonalSettle`；:8518-8570 的 `paintRangeLive`、`beginPersonalDrag`；`PersonalPanel` 的 `subscribeCfg` 订阅、卸载时提交，以及三条滑杆的 `onPointerDown`/`onKeyDown`/`onChange`。
  断言：`a live drag is visible to readers before it is written`、`a live drag is not written on every event`、`committing a drag drops the read cache`、`committing a drag writes once`、`the draft is closed once committed`、`a committed drag is what readers see next`、`a settled drag commits on blur or a tab switch`、`the panel follows a committed drag through the subscription`。
- `scripts/mutate-0243.mjs` 的 8 条变异与上面三项一一对应；只有 8/8 全被拦下，才算这三项修复真的被守住。

## 0.24.2 风格包重载修复的回退边界（P1/P2/P3）

「背景越来越深、界面越来越卡」的根因是风格包重载时的层泄漏：底板块是 `inset: 0` 的全屏深色渐变，`require.async` 期间被顶替的安装仍会把层画上去，而旧层的定时器与观察器还在跑。三项修复彼此独立，按 P1/P2/P3 分三次提交即可单点回退。

- **P1 底板归属**（`lib/client.js`）：模块级 `plateOwner` 与 `plateSeq`，`plateLayer(token)` 内的 `owned()` 守卫（`paint` 与 `remove` 都先判归属）、按 `PLATE_ID` 取回既有节点而不是新建、`sweepPlateLayers()`、`makePackApi` 里的 `plateSeq += 1`/`_plateToken`、`unmountPack` 中的 `plateOwner = null; sweepPlateLayers();`。
  断言：`the plate layer adopts an existing node instead of adding one`、`a stale plate handle paints nothing`、`a stale plate handle never removes the live layer`、`each pack handle carries its plate token`、`unmounting takes the plate layer back`。
- **P2 挂载代际**（`lib/client.js`）：`mountSeq`，`unmountPack` 先清 `mounted` 再自增，`mountPack` 入口的 `if (mounted !== null) unmountPack();`、加载后与挂载后的两次 `if (seq !== mountSeq)` 检查（后者负责撤销已产生的副作用）。
  断言：`the generation is bumped before the early return`、`mounting replaces the pack it finds`、`a mount that lost its generation never lands`、`a mount overtaken after mount() undoes its effects`。
- **P3 泄漏收口**（`lib/client.js`、`lib/client.cyberpunk.js`）：`STRUCTURAL_IDS` 与 `sweepDuplicates()`（在 `apply` 注入样式后、任何绘制前调用）、`_disposeEffects` 末尾的 `listeners.clear()`、赛博朋克 HUD 按 id 复用。
  断言：`a torn-down pack stops receiving broadcasts`、`a reload dedupes the structural layers it inherits`、`the cyberpunk HUD is adopted by id`。
### 壁纸重启：单个视频的播放恢复

- `wantsLoop()` 与 `bindEnded()` 以 `aliveIn(rotationList()).length` 判断是否真有后继：只有一个可播放条目时，即使 `rotate=true` 且 `advance="onEnd"` 也保持循环，遇到提前 `ended` 就显式 `replay()`，避免 `next()` 解析到同一 token 后 `show()` 提前返回、视频停在末帧。
- 原生视频的 `loadedmetadata/loadeddata/canplay/seeked` 事件在解码器就绪后通过 `resumeIfPaused()` 补一次启动；它仍尊重 `hidden/blur/sleep/manual/still` 暂停保持。首次或恢复调用的 `play()` 被拒绝时，每个挂载实例仅允许一次微任务重试（`WeakSet` 限额），永久拒绝不会自旋。
- `playing` 事件确认真实视频帧接管画面后移除低分辨率 `poster`，之后卡顿不会回落到被全屏放大的预览图。
- 媒体错误处理器绑定节点身份；`clearMedia()` / `show()` 换载前调用 `unbindMediaError()`。这样旧节点迟到的 `error` 不会给同 token 的新节点记黑名单并触发二次 teardown。
- 真实桌面诊断显示 `pipeline=native` 但 `error=4 / networkState=3 / readyState=0 / videoSize=0x0`，同时宿主路由对同一 token 的 Range 请求能正常返回 H.264 字节。原因是 token 跨重启稳定，而启动早期命中过的临时错误响应会按稳定 URL 被浏览器缓存，后续 retry 重建元素仍请求同一 URL。视频 URL 现在附加每次运行唯一的 `wall=session-mount` 查询参数；宿主按 pathname 路由，重试必得新 URL，不再重放坏缓存。
- 修复后真实桌面重启确认：同一 Wallpaper Engine 视频达到 `readyState=4 / networkState=1 / error=null / paused=false / videoSize=3840x2160`，播放时间持续前进且海报已清除。调查用的临时诊断计时器随后移除；运行时只保留一次性删除旧 `easy-wall-diag` 键的清理语句。
- `probe-wallpaper-client.mjs` 第 20、21 节与第 19 节的迟到错误检查覆盖以上路径。

- 运行时行为由 `scripts/probe-remount.mjs` 守住：真实 Edge 无头环境中「迟到的安装」与「两次重叠重载」后只允许存在一层底板，收尾后为零。它随 `npm run check` 一起跑，成功输出 `REMOUNT RUNTIME OK`。
- `scripts/mutate-0244.mjs` 的 11 条变异与 P1/P2/P3 一一对应；只有 11/11 全被拦下，才算这三项修复真的被守住。

## 0.25.0 六项改动的逐项回退边界

六项改动落在互不相交的符号上，可按 CHANGELOG 0.25.0 的小节分别回退。除了下面标明的跨文件成对改动，其余都是单文件单处。

- **对话高度**（`lib/client.js`）：`CHAT_GAP` 规格、`CFG_DEFAULTS.chatGap`、`NUM_SPECS`、`HUB_TAB_SCOPE.global`、`applyChatGap()`、`syncRuntime` 里的调用、面板的 `SpecRow(CHAT_GAP)`，以及样式表里 `[data-conversation-content][data-content-phase="active"] [data-composer-seat]` 的 `margin-top`。
  断言：`对话高度 exists with the requested range and default`、`对话高度 is in the config defaults and the numeric table`、`对话高度 belongs to the global page scope`、`对话高度 reaches the stylesheet as a variable, with no gate`、`对话高度 is applied on every runtime sync`、`对话高度 is a top margin on the composer seat, in the active phase`、`对话高度 renders above 留白高度, and 界面不透明度 below it`。
- **界面不透明度**（`lib/client.js` + `lib/client.wallpaper.js`，**成对**）：`UI_ALPHA` 规格、`applyUiAlpha()`（写 `--easy-ui-a`/`--easy-ui-frac`，`<100` 时给 `body` 挂 `data-easy-ui="on"`）、样式表里 frame 与 `::after` 的 `color-mix`（`::before` 标题栏带已改为清空）、`rgba(11, 15, 20, var(--easy-ui-frac, 0.15))` 兜底、面板的 `SpecRow(UI_ALPHA)`，以及壁纸样式表里 `SHELL_FRAME` 的 `background-color`。
  两处必须一起回退：壁纸样式表后注入且特异性更高，只回退中心那一半时，开壁纸后外框会被 `transparent` 盖掉，滑杆看起来失效。
  断言：`界面不透明度 ships at 15% and spans 0 – 100 in 5% steps`、`is in the config defaults and the numeric table`、`belongs to the global page scope`、`publishes both forms of the alpha`、`drops its attribute at 100%`、`is applied on every runtime sync`、`界面不透明度 tints the frame that holds every panel`、`the frame and its pseudo elements are tinted by the same mix`、`the wallpaper frame still honours 界面不透明度`。
- **留白高度放开**（`lib/client.js`）：只有规格里的 `max: 240, step: 4` → `1000 / 10` 与两处注释；语义、变量、CSS 与门控都没动。
  断言：`the gap range is 0 to 1000 in steps of 10`（回退成 240/4 必须让它红）。
- **壁纸暗化默认 0%**（`lib/client.js` + `lib/client.wallpaper.js`，**成对**）：`WALL_DEFAULTS.dim` 与 `createWallpaper` 里 `cfg.dim === undefined ? 0 : cfg.dim` 的兜底。只改一处会让「从未打开过播放页」和「打开过但没有这个键」的机器表现不同。
  断言：`play.dim === 0`（`npm run check` 里的壁纸复位断言），`scripts/probe-wallpaper-client.mjs` 的夹具显式写 `dim`。
- **两套底板默认 0%**（`lib/client.qingxiao.js`、`lib/client.cyberpunk.js`）：`paperOpacity` 与 `plateOpacity` 的 `def`，以及两处 `desc` 里的默认值文字。`syncPaper`/`syncPlate` 的 `alpha <= 0` 分支保留，所以 0 只是「不画底板」，不是把功能关掉。
  断言：`清宵's plate defaults to 0%`、`赛博朋克's plate defaults to 0%`、`names the 0% default`。
- **删除浮层卡片可见度**（整体回退 0.22.0 的一项）：`PERSONAL_DEFAULTS.cardAlpha`、`CARD_ALPHA_STOPS/MIN/MAX/STEP/SNAP`、`clampCardAlpha`、`cardAlphaStop`、`readPersonal`/`applyPersonal` 的 `cardAlpha` 分支、`.easy-stops`/`.easy-stop` 五段 CSS、`cardAlphaRow()`、面板调用与模块导出，以及 `lib/client.wallpaper.js` 里 `--easy-card-alpha` 那组卡片规则。
  断言：`the card-visibility control is gone from the hub`、`the card rule is gone from the wallpaper chunk`、`normalizePersonal` 与 `PERSONAL_DEFAULTS` 的两条存在性断言。恢复该功能请从 `v0.24.2` 一次取回全部符号，不要半留。
- **探针共用常量**：从 0.25.0 起中心样式表引用 `SHELL_FRAME_SELECTOR`，任何自己求值 `style.textContent = [...]` 的探针都要提供它——`probe-tokens`、`probe-zoom`、`probe-field`、`probe-cards`、`probe-plate` 的 vm 沙箱与 `probe-cardart` 的 `Function(...)`。缺这个常量整张样式表求值失败，探针会静默失效。回退界面不透明度后这些常量留着无害。
- 回退时同步删掉 `package.json` 里 `scripts/probe-ui-layout.mjs` 与 `scripts/mutate-0250.mjs` 的挂载，并把 `DEVELOPMENT.md` 两处断言总数改回去。

## 0.25.0 界面不透明度失效修复的回退边界（F1/F2）

「拖界面不透明度没有任何变化」的根因有三层，彼此独立，可按 F1/F2 分别回退：

- **F1 壁纸样式表不再覆盖外框着色**（`lib/client.wallpaper.js`）：外框与 `::before` 的 `color-mix` 规则加 `[data-easy-ui="on"]` 门，兜底值由 100% 改回 30%；结构性清除规则去掉 `SHELL_FRAME + ","` 分支（只清 `SHELL_FRAME *`）；伪元素清除去掉 `::before`，只留 `::after`；`html`、`body`、`#root`、slot、列边框与 `--dsw-specific-sidebar-fill` 的让路规则统一加 `[data-easy-ui="on"]` 门——100% 时属性被 `applyUiAlpha` 摘掉，原生不透明界面挡住壁纸。
  断言：`wallpaper tints the shell frame only under the ui gate`、`wallpaper tints the shell frame's titlebar band`、`the wallpaper frame and its titlebar band are never cleared to transparent`、`wallpaper clears everything inside the shell frame`、`the clear rule leaves the frame itself out`、`only the frame's ::after yields; ::before keeps the tint`、`the caption override rides the same gate as the rest of the yield`；`probe-wallpaper-client.mjs` 的 UI 门/外框着色/::before 保留断言；`probe-ui-cascade.mjs` 的壁纸开启组。
- **F2 底板层移到界面之下，无壁纸时也按界面不透明度让路**（`lib/client.js`）：`#easy-plate-layer` 的 `z-index: 0` → `-1`（仍在壁纸 -2 之上、外框之下）；样式表新增 `body[data-easy-ui="on"]:has(#easy-plate-layer) SHELL_FRAME *:not(...) { background-color: transparent !important; background-image: none !important; }`，弹窗豁免与壁纸模块一致，无底板时 `:has()` 不命中、无副作用。
  断言：`the plate layer sits above the wallpaper and below the interface`、`a pack plate makes the interface yield under the ui gate`、`the plate yield rule carries the whole popup exemption`、`the plate yield rule is gated on the ui attribute`、`the plate yield rule never clears the frame box itself`；`probe-ui-cascade.mjs` 的底板组与双图层组。
- **回归守卫**：新增 `scripts/probe-ui-cascade.mjs`（真实 Edge 无头里依次加载宿主布局规则、中心样式表、壁纸样式表，实测 0/30/100 下外框、`::before`、`::after`、侧栏、会话根的计算透明度，以及底板 `z-index`）与 `scripts/mutate-0251.mjs`（8 条变异，对应 F1/F2 每一处；在修复前快照上实测 9 项断言失败，修复后全绿）。
- **文档与计数**：`DEVELOPMENT.md` 两处断言总数 1401 → 1407；`CHANGELOG.md` 0.25.0 测试小节补充新探针与新变异；`package.json` 的 `check` / `check:probe` 挂载 `probe-ui-cascade.mjs`，`check:mutate` 挂载 `mutate-0251.mjs`。
- 本地回退快照：修复前的 14 个文件与完整工作区 diff 保存在 `.tmp/rollback-0250-ui-alpha/`（`pre-fix.patch` + 逐文件副本），可用 `git apply -R` 或直接覆盖还原。
## 发布与更新流程

1. 修改代码并运行 `node scripts/check.mjs`、`npm run check`、`node scripts/cjk-inventory.mjs` 与相关变异测试。
2. 更新 `CHANGELOG.md`，按语义化版本提升 `package.json` 的 `version`。
3. 提交改动并推送 `main`；创建与版本一致的标签（如 `v0.24.1`）并推送标签。
4. 仓库的 `Release` 工作流校验标签与 `package.json` 版本一致后，运行完整 `npm run check` 离线检查、从 `CHANGELOG.md` 提取当前版本说明、通过 npm Trusted Publishing（OIDC）发布到 npm 并创建带版本化 `.tgz` 的 GitHub Release。发布只走 OIDC 短时凭据，工作流不再读取 `NPM_TOKEN`；旧 Secret 应删除。完整说明、迁移步骤与失败排查见 [`PUBLISHING.md`](PUBLISHING.md)。
   - **npm 正在收窄 bypass-2FA 令牌**：2026-07 起这类令牌不能改账号/包设置（配置 Trusted Publisher 会被 403 拒绝），**2027-01 起失去直接发布能力**，只能暂存等人工 2FA 批准。迁移是一次性的：账号开 2FA → `npm trust github dsh-easy-style --file release.yml --repo ArstraOBY/dsh-easy-style --allow-publish` → 删掉旧 `NPM_TOKEN` Secret。工作流已加 `environment: release` 与发布并发锁，建议在仓库 Settings→Environments 给 `release` 配 required reviewers。
   工作流同时支持手动派发：`gh workflow run release.yml -f tag=v0.24.1` 会检出该标签并走同一套步骤。标签已存在时无法靠重推标签再次触发，失败重跑用这种方式。
5. 已收录到插件市场的条目会从 npm 自动识别新版本；若市场条目尚未收录，按 `awesome-dsh-plugin` 仓库要求提交一次 `data/plugins/<owner>__dsh-easy-style.yml` 即可。
6. 本地通过 link 加载时，更新源码后重新加载插件；独立验证用 `dsh plugin add dsh-easy-style@<version>` 指定确切版本。

### 发布链路的回归守卫

`scripts/check.mjs` 里有一段专守发布链路（15 条断言）。它不测插件行为，只测**「还能不能发版」**这件事本身：

- `release.yml` 必须保留 `id-token: write`，否则 OIDC 路径永远拿不到凭证；
- `release.yml` 只能走 Trusted Publishing（不许出现 `NPM_TOKEN` / `NODE_AUTH_TOKEN` / `--otp`），`npm publish` 必须带 `--provenance`；发布前必须跑完整 `npm run check`，Action 固定到 commit SHA，npm 固定 `11.5.1`，并有 `environment: release` 与发布并发锁；
- `ci.yml` 在 Ubuntu 跑静态检查、在 Windows 跑完整 `npm run check`，`workflow_dispatch` 可手动跑 `npm run check:mutate`；Action 固定 SHA、permissions 只读；
- 允许重复发布、标签与 `package.json` 版本不一致都属于回退，必须被拦；
- 仓库里不许出现令牌形态的字符串，也不许提交 `.npmrc`：凭据只能由 OIDC 短时颁发；`PUBLISHING.md` 必须说明信任发布命令、403 原因、删掉旧 `NPM_TOKEN` Secret 与 `release` 环境配置；`package.json` 必须有 `prepublishOnly` 与 `test` 兜底。

`scripts/mutate-0252.mjs` 对这九处代表性回退逐一注入（`npm run check:mutate` 会跑到），只有 9/9 全被拦下才算这条链路真的被守住。它和其余变异脚本共用 `mutate-lib.mjs` 的备份-恢复机制，因此 `sweep()` 的清单里也登记了 `release.yml` 与 `PUBLISHING.md`：变异途中被杀掉时，下一次运行会自动修复，不会留下一个无法发版的工作流。
