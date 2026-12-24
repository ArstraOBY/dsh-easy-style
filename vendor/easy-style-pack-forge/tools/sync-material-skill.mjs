#!/usr/bin/env node
// sync-material-skill — embed / refresh the material-collector Skill inside the
// framework, with the framework-call overrides applied.
//
//   node tools/sync-material-skill.mjs            copy source → framework
//   node tools/sync-material-skill.mjs --check    only report drift (exit 1 if stale)
//   --source <dir>                               override the source Skill dir
//
// The source of truth is the external material-collector Skill package
// (package.json version). Every sync re-copies the files and injects the
// framework-call mode block (no video, no video question, images + copy only)
// into SKILL.md and the two relevant reference SOPs. VENDOR.json records the
// copied version so selfcheck can flag version drift.

import {
	readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, rmSync, existsSync, copyFileSync
} from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const FW = resolve(HERE, "..");
const DEFAULT_SOURCE = "D:\\My AI\\DSH_X\\ArstraOBY-Studio-Skills\\skills\\material-collector";
const DEST = join(FW, "integrations", "material-collector");

const args = process.argv.slice(2);
const sourceIdx = args.indexOf("--source");
const SOURCE = sourceIdx >= 0 && args[sourceIdx + 1] !== undefined ? resolve(args[sourceIdx + 1]) : DEFAULT_SOURCE;
const CHECK = args.includes("--check");

const SKIP_NAMES = new Set([".git", "node_modules", "__pycache__", ".DS_Store"]);

function walk(dir, rel = "") {
	const out = [];
	for (const name of readdirSync(dir)) {
		if (SKIP_NAMES.has(name)) continue;
		const abs = join(dir, name);
		const r = rel === "" ? name : rel + "/" + name;
		const st = statSync(abs);
		if (st.isDirectory()) out.push(...walk(abs, r));
		else out.push({ rel: r, abs });
	}
	return out;
}

function cleanDir(dir) {
	if (!existsSync(dir)) return;
	for (const name of readdirSync(dir)) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) rmSync(p, { recursive: true, force: true });
		else rmSync(p, { force: true });
	}
}

function frameworkModeBlock(noteLine) {
	return [
		"",
		"> **框架调用模式（easy-style-pack-forge，强制覆盖）**",
		">",
		"> 当本 Skill 由 easy-style-pack-forge 框架调用时（制作 / 优化风格包时为目标收集素材），以下规则优先于本文件中所有与视频、表情包相关的条款：",
		">",
		"> 1. **不收集视频，也不询问用户**：视为用户已明确「不要视频」；禁止调用 `ask_user_question`（或任何弹窗）询问“是否需要收集视频”，不派 `video-scout`，不创建 `_视频` 目录。",
		"> 2. **只收集图片和文案素材**：只收集目标官方图 / 同人图（沿用本 Skill 现行图片配额、命名、去重与验收规则）以及目标资料卡 / 文案（`<目标名>_资料卡.md`）；不收集视频，不收集表情包。",
		"> 3. 根目录检查、来源链接、验收等其余流程按本 Skill 现行规则执行；收集完成后回到框架的风格包制作流程。",
		">",
		"> " + noteLine,
		""
	].join("\n");
}

function injectOverride(file, anchor, block) {
	if (!existsSync(file)) return false;
	let text = readFileSync(file, "utf8");
	if (text.includes("框架调用模式（easy-style-pack-forge")) return true;
	if (anchor && text.includes(anchor)) {
		text = text.replace(anchor, block + "\n" + anchor);
	} else {
		text = block + "\n" + text;
	}
	writeFileSync(file, text, "utf8");
	return true;
}

if (!existsSync(SOURCE)) {
	console.error("sync-material-skill: source not found: " + SOURCE);
	process.exit(1);
}
const srcPkg = JSON.parse(readFileSync(join(SOURCE, "package.json"), "utf8"));
const version = String(srcPkg.version || "0.0.0");

if (CHECK) {
	const vPath = join(DEST, "VENDOR.json");
	if (!existsSync(vPath)) {
		console.error("sync-material-skill: not embedded yet — run: node tools/sync-material-skill.mjs");
		process.exit(1);
	}
	const have = JSON.parse(readFileSync(vPath, "utf8"));
	if (have.version !== version) {
		console.error("sync-material-skill: embedded " + have.version + " != source " + version + " — run: node tools/sync-material-skill.mjs");
		process.exit(1);
	}
	console.log("sync-material-skill: embedded " + have.version + " matches source.");
	process.exit(0);
}

// ── copy ──────────────────────────────────────────────────────────────
mkdirSync(DEST, { recursive: true });
cleanDir(DEST);
const files = walk(SOURCE);
for (const f of files) {
	const to = join(DEST, f.rel);
	mkdirSync(dirname(to), { recursive: true });
	copyFileSync(f.abs, to);
}
console.log("copied " + files.length + " files from " + SOURCE + " (v" + version + ")");

// ── framework-call mode overrides ────────────────────────────────────
const modeText = `# 框架调用模式（easy-style-pack-forge）

本目录是 **easy-style-pack-forge** 内嵌的 **material-collector** 素材收集 Skill 副本（版本见 \`VENDOR.json\`）。

## 何时调用

制作或优化风格包、而目标图片/文案素材尚不齐备时，先按本目录 \`SKILL.md\` 的流程为目标收集素材；**由框架调用时以下规则覆盖上游所有视频/表情包条款**。

## 覆盖规则（强制）

1. **不收集视频，也不询问**：视为用户已明确「不要视频」——不得调用 \`ask_user_question\` 或任何弹窗询问“是否需要收集视频”，不派 \`video-scout\`，不创建 \`_视频\` 目录，不写 \`视频地址.txt\`。
2. **只收集图片与文案素材**：仅收集目标官方图 / 同人图（沿用素材收集 Skill 现行的图片配额 15/8/30、短边 ≥1080、命名、去重、验收规范）以及目标资料卡 / 文案 \`<目标名>_资料卡.md\`；不收集视频，不收集表情包。
3. 素材收集根目录仍按本机配置读取；未配置时按 Skill 规则先让用户指定根目录。
4. 其余流程（来源链接、验收、人工复核提醒、采集记录）按 Skill 现行规则执行；收集完成后继续框架的风格包制作流程。

## 版本同步

素材收集 Skill 源（\`ArstraOBY-Studio-Skills/skills/material-collector\` 的 \`package.json\` 版本）更新后，在框架目录运行：

\`\`\`sh
node tools/sync-material-skill.mjs
\`\`\`

脚本会重拷贝上游文件、重新注入本模式说明并更新 \`VENDOR.json\`；\`node tools/selfcheck.mjs\` 会比对内嵌版本与源版本，不一致时提示运行该命令。
`;
writeFileSync(join(DEST, "FRAMEWORK_MODE.md"), modeText, "utf8");

const skillFile = join(DEST, "SKILL.md");
injectOverride(skillFile, "## 0. ", frameworkModeBlock("详见同目录 `FRAMEWORK_MODE.md`。"));
injectOverride(join(DEST, "references", "编排协议.md"), "## 素材收集根目录（首次使用强制先配置）", frameworkModeBlock("框架调用时：不收集视频、不询问视频、只收集图片与文案素材；详见上级 `FRAMEWORK_MODE.md`。"));
injectOverride(join(DEST, "references", "视频收集SOP.md"), "## 硬指标（不满足不算完成）", frameworkModeBlock("框架调用时：不收集视频、不询问视频；详见上级 `FRAMEWORK_MODE.md`。"));
console.log("framework-call mode injected (SKILL.md + 编排协议.md + 视频收集SOP.md)");

writeFileSync(join(DEST, "VENDOR.json"), JSON.stringify({
	name: srcPkg.name || "@local/material-collector",
	version,
	files: files.length + 4,
	mode: "framework",
	override: "FRAMEWORK_MODE.md"
}, null, 2) + "\n", "utf8");
console.log("wrote VENDOR.json (v" + version + ")");