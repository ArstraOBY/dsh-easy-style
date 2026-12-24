// interview — the confirmation workflow a pack must pass before it can be
// generated.
//
// The shape, and why it is enforced by a tool rather than described in a doc:
// a pack was once built straight from a colour extraction plus an axis guess. It
// measured identical to an existing pack on every slot and had to be redone after
// the user was asked about each one. Asking afterwards cost a full rebuild.
//
//   node tools/interview.mjs <spec> --reference qingxiao[,cyberpunk]
//                                             declare the reference pack(s) — required
//   node tools/interview.mjs <spec>            what still needs a decision
//   node tools/interview.mjs <spec> --ask <slot> --keep [--against <pack>]
//   node tools/interview.mjs <spec> --ask <slot> --custom "..." | --diff "..." | --original "..."
//   node tools/interview.mjs <spec> --summary   the whole table, for the user to
//                                              read as a set
//   node tools/interview.mjs <spec> --approve   record the approval
//
// The slot list is read from the INSTALLED PLUGIN, never from a constant, so a
// plugin release that adds or removes a switch changes what is asked for instead
// of silently going stale.

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { normalize } from "../lib/spec.js";
import {
	CONFIRMATION_VERSION, checkConfirmation, confirmationDrift,
	designFingerprint
} from "../lib/confirm.js";
import { slotTable, structureFingerprint } from "../lib/slots.js";
import { describeSlot } from "../lib/describe.js";

const DEFAULT_REPO = "D:\\My AI\\Plugin\\dsh-easy-style";

const args = process.argv.slice(2);
if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
	console.log(`interview — confirm a pack's slots before generating it

  node tools/interview.mjs <spec.json> --reference qingxiao[,cyberpunk]
  node tools/interview.mjs <spec.json>
  node tools/interview.mjs <spec.json> --ask <slot> --keep [--against <pack>]
  node tools/interview.mjs <spec.json> --ask <slot> --custom "..."
  node tools/interview.mjs <spec.json> --ask <slot> --diff "..."
  node tools/interview.mjs <spec.json> --ask <slot> --original "该包该项原有效果"
  node tools/interview.mjs <spec.json> --summary
  node tools/interview.mjs <spec.json> --prev     undo the most recent answer
  node tools/interview.mjs <spec.json> --approve

  --repo <path>   the installed plugin to read slots from
                  (default: ${DEFAULT_REPO})

A reference pack is required for style references ("keep" means "same as that pack"); use --reference none for 自由创作 (no reference pack). Without either
the answer has nothing to point at. With several references, each slot names the
one it follows via --against. The slot list comes from the installed plugin, so a
plugin release that adds a switch is picked up automatically.`);
	process.exit(0);
}

const specPath = resolve(args[0]);
const repoIndex = args.indexOf("--repo");
const repo = repoIndex > 0 && args[repoIndex + 1] !== undefined
	? resolve(args[repoIndex + 1])
	: DEFAULT_REPO;

let raw;
try {
	raw = JSON.parse(readFileSync(specPath, "utf8"));
} catch (error) {
	console.error("interview: cannot read " + specPath + ": " + error.message);
	process.exit(1);
}

let spec;
try {
	spec = normalize(raw);
} catch (error) {
	console.error("interview: " + error.message);
	process.exit(1);
}

// The confirmation block lives in the RAW json: it is a record of a conversation,
// not a design input, and `normalize` deliberately drops unknown keys so a stale
// record cannot silently satisfy the gate.
function ensureBlock() {
	if (raw.confirmation === undefined || raw.confirmation === null) {
		raw.confirmation = {
			version: CONFIRMATION_VERSION,
			references: [],
			decisions: {},
			summaryApproved: false,
			approvedAt: "",
			structure: ""
		};
	}
	if (raw.confirmation.decisions === undefined) raw.confirmation.decisions = {};
	if (!Array.isArray(raw.confirmation.references)) raw.confirmation.references = [];
	return raw.confirmation;
}

function save() {
	writeFileSync(specPath, JSON.stringify(raw, null, 2) + "\n", "utf8");
}

const block = ensureBlock();

// ── declare the reference pack(s) ─────────────────────────────────────
const refIndex = args.indexOf("--reference");
const freeFlag = args.includes("--free");
if (refIndex > 0 || freeFlag) {
	let declared = [];
	let freeCreation = false;
	if (refIndex > 0) {
		const rawRef = String(args[refIndex + 1] || "").trim();
		if (rawRef === "") {
			console.error("interview: --reference needs one or more pack ids, or \"none\" for 自由创作");
			process.exit(1);
		}
		if (rawRef === "none" || rawRef === "free") {
			freeCreation = true;
		} else {
			declared = rawRef.split(",").map((s) => s.trim()).filter(Boolean);
			if (declared.length === 0) {
				console.error("interview: --reference needs one or more pack ids");
				process.exit(1);
			}
		}
	} else {
		freeCreation = true;
	}
	// Validate against what is actually installed: a typo here would otherwise
	// produce a gate that compares against nothing.
	const available = slotTable(repo, declared);
	if (!available.ok) {
		console.error("interview: " + available.error);
		process.exit(1);
	}
	block.references = declared;
	if (freeCreation) block.freeCreation = true;
	else delete block.freeCreation;
	// The reference defines the slot shape; changing it invalidates any approval.
	block.summaryApproved = false;
	block.approvedAt = "";
	block.structure = structureFingerprint(repo, declared) || "";
	// The version is recorded for the report only — it is deliberately not part of
	// the structure fingerprint, so a release that leaves the slot set alone does
	// not reopen the gate.
	block.pluginVersionAtApproval = available.pluginVersion;
	save();
	console.log("reference  " + (freeCreation ? "自由创作（不参考任何风格包）" : declared.join(", "))
		+ "  (" + available.slotCount + " slots, plugin " + available.pluginVersion + ")");
	console.log("");
	const undecided = available.slots.filter((s) => block.decisions[s.slot] === undefined);
	console.log(undecided.length === 0
		? "all slots already decided — review with --summary"
		: undecided.length + " slot(s) still need a decision; first: " + undecided[0].slot);
	process.exit(0);
}

// ── record one decision ───────────────────────────────────────────────
const askIndex = args.indexOf("--ask");
if (askIndex > 0) {
	const slot = args[askIndex + 1];
	if (slot === undefined) {
		console.error("interview: --ask needs a slot name");
		process.exit(1);
	}
	if (block.references.length === 0 && block.freeCreation !== true) {
		console.error("interview: declare the reference pack first, or use --reference none for 自由创作:");
		console.error("  node tools/interview.mjs " + args[0] + " --reference qingxiao");
		console.error("  node tools/interview.mjs " + args[0] + " --reference none");
		process.exit(1);
	}
	const table = slotTable(repo, block.references);
	if (!table.ok) {
		console.error("interview: " + table.error);
		process.exit(1);
	}
	const row = table.slots.find((s) => s.slot === slot);
	if (row === undefined) {
		console.error("interview: unknown slot «" + slot + "»" + (block.references.length > 0 ? " for reference " + block.references.join(", ") : " in free creation"));
		console.error("  known: " + table.slots.map((s) => s.slot).join(", "));
		process.exit(1);
	}

	const keep = args.includes("--keep");
	const customIndex = args.indexOf("--custom");
	const diffIndex = args.indexOf("--diff");
	const originalIndex = args.indexOf("--original");
	const againstIndex = args.indexOf("--against");
	let kind = null;
	let note = "";
	if (keep) kind = "keep";
	else if (customIndex > 0) { kind = "custom"; note = String(args[customIndex + 1] || ""); }
	else if (diffIndex > 0) { kind = "diff"; note = String(args[diffIndex + 1] || ""); }
	else if (originalIndex > 0) { kind = "original"; note = String(args[originalIndex + 1] || ""); }

	if (kind === "keep" && block.freeCreation === true) {
		console.error("interview: 自由创作没有参考包，不能用 --keep；请用 --custom、--diff 或 --original");
		process.exit(1);
	}
	if (kind === null) {
		console.error("interview: say how «" + slot + "» should behave: --keep, --custom \"...\", --diff \"...\" or --original \"...\"");
		console.error("");
		console.error("  this slot at " + row.position + " is " + row.key + (block.references.length > 0 ? " in " + block.references[0] : " in the slot table") + ":");
		console.error("    " + describeSlot(slot, spec));
		process.exit(1);
	}
	if (kind !== "keep" && note.trim() === "") {
		console.error("interview: --" + kind + " needs a note describing " + (kind === "original" ? "the target pack's existing effect" : "the treatment"));
		process.exit(1);
	}

	// `keep` points at one named reference. With a single reference it is implied;
	// with several, the answer differs per slot and must be said.
	let against = "";
	if (kind === "keep") {
		if (againstIndex > 0 && args[againstIndex + 1] !== undefined) {
			against = String(args[againstIndex + 1]);
		} else if (block.references.length === 1) {
			against = block.references[0];
		} else {
			console.error("interview: «keep» needs --against <pack> when several references are declared");
			console.error("  references: " + block.references.join(", "));
			process.exit(1);
		}
		if (!block.references.includes(against)) {
			console.error("interview: --against «" + against + "» is not a declared reference");
			process.exit(1);
		}
	}

	const entry = { kind, note: note.trim(), at: new Date().toISOString() };
	if (against !== "") entry.against = against;
	block.decisions[slot] = entry;
	block.summaryApproved = false;
	block.approvedAt = "";
	save();

	const decided = table.slots.filter((s) => block.decisions[s.slot] !== undefined).length;
	console.log("recorded  " + slot + " → " + kind
		+ (against === "" ? "" : " (" + against + ")")
		+ (note === "" ? "" : " («" + note + "»)"));
	console.log("progress  " + decided + " / " + table.slotCount);
	const next = table.slots.filter((s) => block.decisions[s.slot] === undefined);
	if (next.length > 0) {
		console.log("");
		console.log("still undecided (" + next.length + "): " + next.map((s) => s.slot).join(", "));
	} else {
		console.log("");
		console.log("all slots decided — print the summary for approval:");
		console.log("  node tools/interview.mjs " + args[0] + " --summary");
	}
	process.exit(0);
}

// ── step back: undo the most recent decision ──────────────────────────
//
// The "上一项" button on a slot popup. The answer is simply dropped, so the slot
// returns to `undecided` and the gate re-reads it; nothing else needs unwinding
// because the confirmation fingerprint is derived, not stored per step.
if (args.includes("--prev")) {
	const recorded = Object.entries(block.decisions)
		.filter(([, v]) => v !== undefined && v !== null && typeof v.at === "string" && v.at !== "");
	if (recorded.length === 0) {
		console.error("interview: nothing to step back to — no slot has been decided yet");
		process.exit(1);
	}
	recorded.sort((a, b) => String(a[1].at).localeCompare(String(b[1].at)));
	const lastSlot = recorded[recorded.length - 1][0];
	const last = recorded[recorded.length - 1][1];
	delete block.decisions[lastSlot];
	block.summaryApproved = false;
	block.approvedAt = "";
	save();
	console.log("undone  " + lastSlot + "  (was " + last.kind + (last.note ? ": «" + last.note + "»" : "") + ")");
	console.log("");
	console.log("  " + describeSlot(lastSlot, spec));
	console.log("");
	console.log("re-answer it with:");
	console.log("  node tools/interview.mjs " + args[0] + " --ask " + lastSlot + (block.freeCreation === true ? " --custom \"...\"" : " --keep"));
	console.log("  node tools/interview.mjs " + args[0] + " --ask " + lastSlot + " --custom \"...\"");
	console.log("  node tools/interview.mjs " + args[0] + " --ask " + lastSlot + " --diff \"...\"");
	process.exit(0);
}

// ── approve ───────────────────────────────────────────────────────────
if (args.includes("--approve")) {
	const gate = checkConfirmation(spec, { repo });
	if (gate.pending.length > 0) {
		console.error("interview: cannot approve — " + gate.pending.length + " slot(s) still undecided:");
		const table = gate.table;
		for (const slot of gate.pending) {
			const row = table === null ? undefined : table.slots.find((s) => s.slot === slot);
			console.error("  · " + slot + (row === undefined ? "" : "  `" + row.key + "`"));
		}
		process.exit(1);
	}
	if (gate.failures.length > 0) {
		console.error("interview: cannot approve:");
		for (const line of gate.failures) console.error("  ✗ " + line);
		process.exit(1);
	}
	block.fingerprint = designFingerprint(spec);
	block.structure = structureFingerprint(repo, block.references) || "";
	block.pluginVersionAtApproval = gate.table === null ? "" : gate.table.pluginVersion;
	block.summaryApproved = true;
	block.approvedAt = new Date().toISOString();
	save();
	console.log("approved  " + block.approvedAt);
	console.log("design fingerprint recorded — changing a decision reopens the gate;");
	console.log("a colour or copy edit does not.");
	process.exit(0);
}

// ── summary / progress ────────────────────────────────────────────────
if (block.references.length === 0 && block.freeCreation !== true) {
	console.log("interview — " + spec.name + " (" + spec.id + ")");
	console.log("");
	console.log("no reference pack declared. Choose one or more from the installed plugin, or use 自由创作 (no reference):");
	const live = slotTable(repo, ["qingxiao"]);
	const available = live.ok ? live.live.packs.map((p) => p.id) : [];
	console.log("  node tools/interview.mjs " + args[0] + " --reference " + (available[0] || "qingxiao"));
	console.log("  node tools/interview.mjs " + args[0] + " --reference none");
	console.log("");
	console.log("installed packs: " + (available.length > 0 ? available.join(", ") : "(none found)"));
	process.exit(1);
}

const gate = checkConfirmation(spec, { repo });
const drift = confirmationDrift(spec);
const table = gate.table;

if (args.includes("--summary")) {
	console.log("# " + spec.name + " (" + spec.id + ") — " + table.slotCount + " 项确认清单");
	console.log("");
	console.log((block.freeCreation === true ? "参考风格：自由创作（不参考任何风格包）" : "参考包：" + block.references.join(", "))
		+ "　插件：" + table.pluginVersion
		+ "　状态：" + (block.summaryApproved && !drift.drifted && gate.structureDrift === null ? "已批准" : "待批准"));
	if (gate.structureDrift !== null) console.log("结构变更：" + gate.structureDrift.reason);
	console.log("");
	console.log("| # | 槽位 | " + (block.freeCreation === true ? "槽位键" : "参考包中的键") + " | 决定 | 对齐 | 说明 |");
	console.log("|---|---|---|---|---|---|");
	table.slots.forEach((row) => {
		const d = block.decisions[row.slot];
		const kind = d === undefined ? "**未决**" : d.kind === "keep" ? "保持" : d.kind === "original" ? "保留原有" : d.kind === "custom" ? "自定义" : "差异化";
		const against = d === undefined || d.against === undefined ? "—" : d.against;
		const note = d === undefined ? "—" : (d.note === "" ? (d.kind === "keep" ? "与参考包相同" : "—") : d.note);
		console.log("| " + row.position + " | " + row.slot + " | `" + row.key + "` | " + kind + " | " + against + " | " + note + " |");
	});
	console.log("");
	const decided = table.slots.filter((s) => block.decisions[s.slot] !== undefined);
	const kept = decided.filter((s) => block.decisions[s.slot].kind === "keep").length;
	const original = decided.filter((s) => block.decisions[s.slot].kind === "original").length;
	const custom = decided.length - kept - original;
	console.log("保持 " + kept + " 项，保留原有 " + original + " 项，自定义/差异化 " + custom + " 项，未决 "
		+ (table.slotCount - decided.length) + " 项。");
	if (gate.pending.length === 0 && !block.summaryApproved) {
		console.log("");
		console.log("确认无误后执行：");
		console.log("  node tools/interview.mjs " + args[0] + " --approve");
	}
	process.exit(0);
}

console.log("interview — " + spec.name + " (" + spec.id + ")");
console.log("");
console.log("  " + (block.freeCreation === true ? "free creation 不参考任何风格包" : "reference  " + block.references.join(", ")) + "  (plugin " + table.pluginVersion + ")");
const decided = table.slots.filter((s) => block.decisions[s.slot] !== undefined);
console.log("  decided    " + decided.length + " / " + table.slotCount);
console.log("  approved   " + (block.summaryApproved ? "yes (" + block.approvedAt + ")" : "no"));
if (drift.drifted) console.log("  drift      " + drift.reason + " — approval no longer valid");
if (gate.structureDrift !== null) console.log("  structure  " + gate.structureDrift.reason);
console.log("");

// A slot the plugin added but the label table does not name yet. It cannot be
// decided until it has a name, so it is listed separately from `undecided` —
// with the pack's own wording, which is what a name gets written from.
if (table.unnamed.length > 0) {
	console.log("需要补语义名的槽位（插件新增，SLOT_NAMES 尚未覆盖）:");
	for (const u of table.unnamed) {
		const bits = [];
		if (u.label !== "") bits.push("「" + u.label + "」");
		if (u.en !== "") bits.push(u.en);
		if (u.group !== "") bits.push("分组 " + u.group);
		console.log("  · 第 " + u.position + " 项  `" + u.key + "`"
			+ (bits.length === 0 ? "" : "  插件里叫 " + bits.join(" / ")));
	}
	console.log("");
	console.log("  在 lib/slots.js 的 SLOT_NAMES 第 " + table.unnamed[0].position
		+ " 位补上名字，再逐项确认。");
	console.log("");
}
if (gate.pending.length > 0) {
	console.log("undecided:");
	for (const slot of gate.pending) {
		const row = table.slots.find((s) => s.slot === slot);
		console.log("  · " + slot.padEnd(15) + "`" + (row === undefined ? "?" : row.key) + "`  " + describeSlot(slot, spec).slice(0, 54));
	}
	console.log("");
	console.log("ask one at a time:");
	console.log("  node tools/interview.mjs " + args[0] + " --ask " + gate.pending[0] + (block.freeCreation === true ? " --custom \"...\"" : " --keep"));
	console.log("  node tools/interview.mjs " + args[0] + " --ask " + gate.pending[0] + " --custom \"...\"");
} else if (table.unnamed.length > 0) {
	// Every *named* slot is decided, but the plugin has a slot with no name yet,
	// so the pack is not complete. Saying "all slots decided" here would contradict
	// the count printed above.
	console.log("named slots are all decided, but " + table.unnamed.length
		+ " new slot(s) still need a semantic name — see above.");
} else {
	console.log("all slots decided. review the summary, then approve:");
	console.log("  node tools/interview.mjs " + args[0] + " --summary");
	if (!block.summaryApproved) console.log("  node tools/interview.mjs " + args[0] + " --approve");
}
for (const line of gate.failures) console.log("  ✗ " + line);
process.exit(gate.ok && gate.approved && !drift.drifted && gate.structureDrift === null ? 0 : 1);
