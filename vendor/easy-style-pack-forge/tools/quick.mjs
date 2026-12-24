#!/usr/bin/env node
// quick — 快速制作模式 (fast mode).
//
//   node tools/quick.mjs <spec.json> --reference qingxiao,wanzhou --target "目标风格说明"
//   node tools/quick.mjs <spec.json> --reference none --target "目标风格说明"   # 自由创作
//
// What it does, in one shot:
//   1. declares the reference pack(s), exactly as `interview --reference` does;
//   2. records every still-undecided slot with kind `custom` and the slot's own
//      description as the note — the spec's design block already carries the
//      framework's recommended choice for each slot;
//   3. runs the fast-mode self-check (target-style fit, personalization against
//      the references and the other shipped packs, user-habit checks);
//   4. only if every check passes, writes the design fingerprint and approves the
//      summary itself (no second user round), marking `confirmation.fast`.
//
// The user still gets the per-item HTML preview afterwards and decides by hand
// whether the pack is installed into the plugin.

import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { normalize, DESIGN_AXES } from "../lib/spec.js";
import { CONFIRMATION_VERSION, checkConfirmation, designFingerprint } from "../lib/confirm.js";
import { slotTable, structureFingerprint } from "../lib/slots.js";
import { describeSlot } from "../lib/describe.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const FW = resolve(HERE, "..");
const DEFAULT_REPO = "D:\\My AI\\Plugin\\dsh-easy-style";

const args = process.argv.slice(2);
if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
	console.log(`quick — 快速制作模式：自动记录全部槽位、自查并批准

  node tools/quick.mjs <spec.json> --reference qingxiao[,wanzhou] --target "目标风格一句话"

  --reference <ids>   必填；参考包（与 interview 相同）；none 表示自由创作（不参考任何风格包）
  --target <text>     必填；目标风格说明，写入 confirmation.fast.audit
  --repo <path>       插件目录（默认：${DEFAULT_REPO}）
  --dry-run           只打印自查结果，不写回 spec

快速制作模式下：所有选项自动选推荐项；最终清单由框架按目标风格、个性化程度与
用户创作习惯自查，通过后自动批准并进入 forge；制作完成只出风格包卡片预览（card-preview.mjs），
是否加入插件由用户手动确认。`);
	process.exit(0);
}

const specPath = resolve(args[0]);
const repoIdx = args.indexOf("--repo");
const repo = repoIdx > 0 && args[repoIdx + 1] !== undefined ? resolve(args[repoIdx + 1]) : DEFAULT_REPO;
const refIdx = args.indexOf("--reference");
const refArg = refIdx > 0 ? String(args[refIdx + 1] || "").trim() : "";
const freeCreation = args.includes("--free") || refArg === "none" || refArg === "free";
const refs = freeCreation ? [] : refArg.split(",").map((s) => s.trim()).filter(Boolean);
const targetIdx = args.indexOf("--target");
const target = targetIdx > 0 ? String(args[targetIdx + 1] || "").trim() : "";
const dryRun = args.includes("--dry-run");

if (!freeCreation && refs.length === 0) {
	console.error("quick: 需要 --reference <pack[,pack]> 或 --reference none（自由创作，不参考任何风格包）");
	process.exit(1);
}
if (target === "") {
	console.error("quick: 需要 --target \"目标风格一句话\"");
	process.exit(1);
}

let raw;
try {
	raw = JSON.parse(readFileSync(specPath, "utf8"));
} catch (e) {
	console.error("quick: 无法读取 " + specPath + ": " + e.message);
	process.exit(1);
}
let spec;
try {
	spec = normalize(raw);
} catch (e) {
	console.error("quick: " + e.message);
	process.exit(1);
}

if (raw.confirmation === undefined || raw.confirmation === null) {
	raw.confirmation = { version: CONFIRMATION_VERSION, references: [], decisions: {}, summaryApproved: false, approvedAt: "", structure: "" };
}
const block = raw.confirmation;
if (block.decisions === undefined || block.decisions === null) block.decisions = {};

// ── reference ────────────────────────────────────────────────────────────
const table = slotTable(repo, refs);
if (!table.ok) {
	console.error("quick: " + table.error);
	process.exit(1);
}
const previousRefs = Array.isArray(block.references) ? block.references.join(",") : "";
const previousFree = block.freeCreation === true;
if (refs.join(",") !== previousRefs || freeCreation !== previousFree) {
	block.references = refs;
	if (freeCreation) block.freeCreation = true;
	else delete block.freeCreation;
	block.summaryApproved = false;
	block.approvedAt = "";
} else if (freeCreation) {
	block.freeCreation = true;
}
block.structure = structureFingerprint(repo, refs) || "";
block.pluginVersionAtApproval = table.pluginVersion;

// ── auto-fill every undecided slot (推荐项 = spec 已写的效果) ─────────────
const now = new Date().toISOString();
let filled = 0;
for (const row of table.slots) {
	if (block.decisions[row.slot] === undefined) {
		block.decisions[row.slot] = { kind: "custom", note: describeSlot(row.slot, spec), at: now };
		filled += 1;
	}
}

// ── fast-mode self-check ────────────────────────────────────────────────
const audit = [];
const need = (ok, label, detail) => {
	audit.push({ label, ok: Boolean(ok), detail: detail === undefined ? "" : String(detail) });
	return Boolean(ok);
};

const allSpecs = {};
const specDir = join(FW, "spec");
if (existsSync(specDir)) {
	for (const f of readdirSync(specDir)) {
		if (!f.endsWith(".spec.json")) continue;
		try {
			const s = JSON.parse(readFileSync(join(specDir, f), "utf8"));
			if (s.id) allSpecs[s.id] = s;
		} catch { /* skip broken spec */ }
	}
}

// 1. 目标风格：名称、标语、配色、主题闭环
need(spec.name && spec.en && spec.tagline, "目标风格身份齐全", spec.name + " / " + spec.en + " / " + spec.tagline);
need(DESIGN_AXES && Object.keys(DESIGN_AXES).every((k) => spec.design[k] !== undefined), "设计轴全部有值", Object.keys(DESIGN_AXES).length + " 轴");
const descsOk = table.slots.every((row) => {
	const d = describeSlot(row.slot, spec);
	return typeof d === "string" && d.length > 0 && d !== "这套风格的一项外观。";
});
need(descsOk, "每个槽位的说明文案都由 describeSlot 生成", table.slots.length + " 槽位");

// 2. 个性化：与每个参考包（自由创作时与所有现有风格包的最小差异）在 ≥6 条设计轴上不同，且标记/符号不重复
let minDiff = 99;
const diffDetail = [];
const diffIds = refs.length > 0 ? refs : Object.keys(allSpecs).filter((id) => id !== spec.id);
for (const id of diffIds) {
	const ref = allSpecs[id];
	if (!ref || !ref.design) continue;
	const axes = Object.keys(DESIGN_AXES).filter((k) => JSON.stringify(spec.design[k]) !== JSON.stringify(ref.design[k]));
	minDiff = Math.min(minDiff, axes.length);
	diffDetail.push(id + ":" + axes.length);
}
need(minDiff >= 6,
	refs.length > 0 ? "与每个参考包在 ≥6 条设计轴上不同" : "与所有现有风格包最小差异 ≥6 条设计轴",
	diffDetail.join(", ") || (refs.length > 0 ? "no reference spec found" : "no existing spec found"));
need(Object.values(spec.design).some((v) => Array.isArray(v) ? v.length > 0 : true), "设计轴有实质取值");

const motif = spec.identity && spec.identity.motif;
const glyph = spec.identity && spec.identity.glyphs && spec.identity.glyphs.main;
const motifClash = Object.entries(allSpecs).filter(([id, s]) => id !== spec.id && s.identity && s.identity.motif === motif).map(([id]) => id);
const glyphClash = Object.entries(allSpecs).filter(([id, s]) => id !== spec.id && s.identity && s.identity.glyphs && s.identity.glyphs.main === glyph).map(([id]) => id);
need(motif && !motifClash.includes(spec.id) && motifClash.length === 0, "卡片 motif 独占", motif + (motifClash.length ? " 与 " + motifClash.join(",") + " 重合" : ""));
need(glyph && glyphClash.length === 0, "个性符号独占", glyph + (glyphClash.length ? " 与 " + glyphClash.join(",") + " 重合" : ""));

const primary = spec.roles && spec.roles.primary && spec.roles.primary.hex;
const primaryClash = Object.entries(allSpecs).filter(([id, s]) => id !== spec.id && s.roles && s.roles.primary && s.roles.primary.hex === primary).map(([id]) => id);
need(primary && primaryClash.length === 0, "主色与其它包不重复", primary + (primaryClash.length ? " 与 " + primaryClash.join(",") + " 重合" : ""));

// 3. 用户创作习惯：文案、标签、附加效果
const copy = spec.copy || {};
const copyKeys = ["tabBase", "tabWorking", "emptyLine", "workingLabel", "dockGlyph", "sendHint"];
const copyOk = copyKeys.every((k) => typeof copy[k] === "string" && copy[k].trim() !== "");
need(copyOk, "个性化文案齐全（标签页/生成中/空状态/目标栏/发送提示）", copyKeys.map((k) => copy[k] || "—").join(" | "));
need(typeof copy.tabWorking === "string" && copy.tabWorking.endsWith(" "), "生成中前缀保留末尾空格分隔", JSON.stringify(copy.tabWorking));
need(copy.tabBase && String(copy.tabBase).includes(glyph || "\u0000"), "标签页默认文案包含个性符号", copy.tabBase);
const labelCount = spec.labels ? Object.keys(spec.labels).length : 0;
need(labelCount >= 10, "功能项名称按本包改写 ≥10 项", labelCount + " 项");
need(Array.isArray(spec.design.extras) && spec.design.extras.length > 0, "带至少一项附加效果", (spec.design.extras || []).join(","));
need(spec.palette && spec.palette.ink && spec.palette.accent && spec.palette.paper, "配色有墨底/强调色/纸面", [spec.palette && spec.palette.ink, spec.palette && spec.palette.accent].join(" / "));

// 4. 门禁自身：结构/槽位齐全
const gate = checkConfirmation(spec, { repo });
need(gate.pending.length === 0, "全部槽位都有决定", gate.pending.length ? "未决: " + gate.pending.join(",") : table.slotCount + " / " + table.slotCount);
need(gate.failures.length === 0, "确认门禁无失败项", gate.failures.join("；"));

const failed = audit.filter((a) => !a.ok);
console.log("quick — " + spec.name + " (" + spec.id + ")  快速制作自查");
console.log("参考风格: " + (freeCreation ? "自由创作（不参考任何风格包）" : refs.join(", ")) + "  插件: " + table.pluginVersion + "  目标: " + target);
console.log("自动补全槽位: " + filled + " / " + table.slotCount);
console.log("");
for (const a of audit) console.log("  " + (a.ok ? "✓" : "✗") + " " + a.label + (a.detail ? "  — " + a.detail : ""));
console.log("");

if (failed.length > 0) {
	console.error("快速制作自查未通过（" + failed.length + " 项）——未批准。");
	process.exit(1);
}

if (!dryRun) {
	block.fingerprint = designFingerprint(spec);
	block.summaryApproved = true;
	block.approvedAt = new Date().toISOString();
	block.fast = {
		enabled: true,
		target,
		at: block.approvedAt,
		audit: audit.map((a) => a.label + "：" + a.detail)
	};
	writeFileSync(specPath, JSON.stringify(raw, null, 2) + "\n", "utf8");
	console.log("快速制作：自查全部通过，已自动批准（" + block.approvedAt + "）。");
	console.log("下一步：node tools/forge.mjs " + args[0] + " --regenerate");
} else {
	console.log("dry-run：自查通过，未写回。");
}