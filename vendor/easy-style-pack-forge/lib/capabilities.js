// The capability matrix: what each pack can actually do.
//
// A shared table used by `selfcheck.mjs`, so the framework can report coverage
// instead of relying on someone remembering to look. Two failure modes it catches,
// both of which happened:
//
//   · an axis is set in the spec but the branch never runs, because an earlier
//     branch in the same chain wins. 蕾米埃尔 had `reveal: bevel` alongside
//     `hover: single` and got no hover motion at all — nothing errored, the rule
//     simply was not emitted.
//   · a pack stops emitting something it used to. A name-based diff cannot see
//     this, because every pack prefixes its keyframes with its own vocabulary
//     (`qxSweep`, `fcQi`, `rmSweep`), so "missing qxSweep" is meaningless.
//
// So capabilities are detected by CSS SHAPE, not by name: a hover slide is
// `background-size: 0% 100%`, a curtain is `CurtainL|CurtainR`, and so on.

import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Each row: [label, matcher, the axis value it proves is emitted].
export const CAPABILITIES = [
	["顶边扫光", /translateX\(-60%\) scaleX/, "topEdge: hairline"],
	["顶边幕布", /CurtainL|CurtainR/, "topEdge: curtain"],
	["顶边双翼", /@keyframes\s+\w*Wing\s*\{/, "topEdge: wings"],
	["顶边斜纹", /repeating-linear-gradient\(-45deg/, "topEdge: tape"],
	["悬停纵向扫光", /translateY\(-100%\)/, "hover: single"],
	["悬停滑入", /background-size: 0% 100%, 3px 100%/, "reveal: slide"],
	["悬停扫描线", /hoverScan|HoverScan/, "hover: loop"],
	["悬停静态描边", /inset 0 0 0 1px [^;]*;\s*transition: box-shadow/, "reveal: bevel"],
	["按钮呼吸", /0%, 100% \{ box-shadow: 0 0 0 0/, "buttonMotion: breath"],
	["按钮脉冲", /0% \{ box-shadow: 0 0 0 0[^}]*\}[\s\S]{0,80}50% \{ box-shadow: 0 0 0 3px/, "buttonMotion: pulse"],
	["Logo 呼吸", /LogoBreath/, "logoMotion: aura"],
	["Logo 故障", /LogoGlitch/, "logoMotion: glitch"],
	["旋转", /rotate\(-?360deg\)/, "spin: linear|counter|steps"],
	["双环反向", /SpinRev/, "spin: dual"],
	["进度条流动", /background-position: -160px 0/, "progressBar"],
	["进度条冰裂", /BarCrack|QiCrack/, "extras: crack"],
	["进度条横瞳", /@keyframes\s+\w*Glance\s*\{/, "extras: glance"],
	["悬停竖瞳", /@keyframes\s+\w*Pupil\s*\{/, "reveal: pupil"],
	["脉动菱形", /@keyframes\s+\w*Diamond\s*\{/, "spin: diamond"],
	["选中行竖条", /border-left: 2px solid/, "rowMark: spine"],
	["选中行描边", /inset 0 0 0 1\.5px/, "rowMark: frame"],
	["冻结晶格", /repeating-conic-gradient/, "extras: freeze"],
	["代码块纹理", /repeating-linear-gradient\(45deg/, "extras: lattice"],
	["焦点四角", /background-size: 7px 1px, 1px 7px/, "focusFx: corner"],
	["焦点下划线", /background-size: 100% 2px/, "focusFx: underline"],
	["面板底板", /--easy-surface-base:/, "surface plates"],
	["滚动条", /::-webkit-scrollbar/, "scrollbar"],
	["通知", /ToastIn/, "notices"],
	["错误告警", /--easy-danger|easy-danger-strong/, "errorAlert"],
	["发送提示", /HintSheen|hintSheen/, "sendHint"]
];

/**
 * Which capabilities a chunk actually contains.
 */
export function capabilitiesOf(source) {
	const out = [];
	for (const [label, matcher, axis] of CAPABILITIES) {
		if (matcher.test(source)) out.push(label);
	}
	return out;
}

/**
 * Every pack the framework can check, and where its chunk lives.
 *
 * Two sources, deliberately:
 *   · `installed` — what the plugin actually ships. This is the ground truth the
 *     framework has to keep up with, so it is checked first.
 *   · `generated` — what the framework emitted but the plugin does not have yet.
 *     A pack that is finished but not installed still has to satisfy the matrix,
 *     or the gap only surfaces at install time.
 *
 * A pack in both lists is checked once, against the installed copy: that is the
 * one users run.
 */
export function packSources(pluginLib, outDir) {
	const packs = new Map();

	if (existsSync(pluginLib)) {
		for (const name of readdirSync(pluginLib)) {
			const m = /^client\.([a-z0-9-]+)\.js$/.exec(name);
			if (m === null) continue;
			if (m[1] === "wallpaper") continue;
			packs.set(m[1], { source: "installed", path: join(pluginLib, name) });
		}
	}

	if (existsSync(outDir)) {
		for (const name of readdirSync(outDir)) {
			const m = /^client\.([a-z0-9-]+)\.js$/.exec(name);
			if (m === null) continue;
			if (packs.has(m[1])) {
				// Already known from the plugin — keep that path, note the overlap.
				packs.get(m[1]).alsoGenerated = join(outDir, name);
				continue;
			}
			packs.set(m[1], { source: "generated", path: join(outDir, name) });
		}
	}

	return packs;
}
