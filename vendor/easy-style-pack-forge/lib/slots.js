// Slot identity: what a "function" is, independent of what a pack calls it.
//
// The gate used to carry a hardcoded list of 23 switch keys and demand all of
// them. That was wrong twice over:
//
//   · the count is not stable — the plugin has already moved between releases,
//     and a hardcoded number is stale the moment it ships;
//   · a key name is a pack's own vocabulary, not an identity. 清宵's `swordLight`,
//     赛博朋克's `hazard` and 冰皇's `aurora` are the same capability — the top
//     edge — and comparing key names across packs finds no relationship at all.
//
// So identity is a SLOT: an ordered capability, position-stable across packs.
// A pack may name its slots anything; the slot order is what the framework reads,
// and it is read from the installed plugin rather than declared here.
//
// The one thing this file does declare is the *semantic* name for each position,
// because "slot 6" tells a person nothing. That mapping is checked against the
// live plugin: if the plugin grows or loses a slot, `slotTable()` reports it and
// the gate refuses rather than silently comparing the wrong pair.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

// The canonical semantic names, in the order every shipped pack declares them.
//
// This is a LABEL table, not a requirement list: the gate derives how many slots
// exist from the plugin, and uses these names to talk about them. When the plugin
// adds a slot the table will be short by one, `slotTable()` says so by position,
// and the fix is to name the new slot here — a deliberate act, not a silent pass.
export const SLOT_NAMES = [
	"fonts",          // 1  标题字体
	"darkLock",       // 2  锁定墨色
	"plate",          // 3  底板（清宵叫 inkPaper）
	"scrollbar",      // 4  滚动条与选区
	"focusRing",      // 5  焦点环
	"topEdge",        // 6  顶部光带（swordLight / hazard / aurora）
	"headingGlow",    // 7  标题辉光
	"logo",           // 8  Logo 动效（logoAura / logoGlitch / frostAura）
	"sessionTint",    // 9  会话行配色（sessionJade / sessionRarity / frostTassel）
	"selectedRow",    // 10 选中会话（selectedInk / selectedGlow / selectedCrown）
	"rowHover",       // 11 悬停（hoverBlade / kiroshi / frostGlide）
	"sidebarChrome",  // 12 侧栏细节
	"composer",       // 13 输入框
	"primaryButton",  // 14 主按钮（primaryBreath / primaryPulse / crownBreath）
	"workingHud",     // 15 生成态 HUD
	"progressBar",    // 16 进度光条（qiBar / stamina / starcall）
	"emptyLine",      // 17 空状态文案（emptyVerse / flavorLine / emptyOath）
	"codeBlock",      // 18 代码块（codeScroll / codeStyle / codeFrost）
	"missionDock",    // 19 目标栏
	"sendHint",       // 20 发送提示（qiHint / executeHint / verdictHint）
	"notices",        // 21 通知
	"errorAlert",     // 22 错误告警
	"tabTitle"        // 23 标签页标题
];

/**
 * Read every pack's real slot list from an installed plugin.
 *
 * Returns the roster in plugin order, each pack's keys in declaration order, the
 * slot count, and any structural disagreement between packs. Nothing is assumed:
 * a plugin that ships four packs, or a pack with 24 switches, is described
 * correctly rather than rejected for not matching a constant.
 */
export function readPluginSlots(repo) {
	const lib = join(repo, "lib");
	const manifest = JSON.parse(readFileSync(join(repo, "package.json"), "utf8"));
	const hubSource = readFileSync(join(lib, "client.js"), "utf8");
	const roster = [...hubSource.matchAll(/chunk:\s*"\.\/(client\.[a-z0-9-]+\.js)"/g)].map((m) => m[1]);

	const packs = [];
	for (const file of roster) {
		let entry = null;
		const sandbox = {
			window: { __ModuleLoader__: { load(d) { entry = d; } } },
			document: {
				createElement: () => ({ setAttribute() {}, appendChild() {}, remove() {}, style: {}, textContent: "" }),
				head: { appendChild() {} },
				documentElement: { appendChild() {} },
				body: { hasAttribute: () => false, setAttribute() {}, removeAttribute() {}, classList: { add() {}, remove() {} } },
				getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], title: ""
			},
			MutationObserver: class { observe() {} disconnect() {} },
			setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {},
			console
		};
		vm.runInNewContext(readFileSync(join(lib, file), "utf8"), sandbox, { filename: file });
		if (entry === null) continue;
		const pack = entry.factory(() => { throw new Error("no require"); });
		packs.push({
			id: pack.id,
			name: pack.name,
			file,
			keys: (pack.toggles || []).map((t) => t.key),
			// The pack's own human-readable label and English name per key. The gate
			// does not use these as slot names — the semantic table is hand-written on
			// purpose — but when a slot has no name yet they are what the author needs
			// in front of them to write one.
			toggles: (pack.toggles || []).map((t) => ({
				key: t.key,
				label: t.label === undefined ? "" : t.label,
				en: t.en === undefined ? "" : t.en,
				group: t.group === undefined ? "" : t.group,
				def: t.def === undefined ? null : t.def
			})),
			groups: (pack.groups || []).map((g) => g.id),
			sliders: (pack.sliders || []).map((s) => s.key),
			fields: (pack.fields || []).map((f) => f.key)
		});
	}

	// The reference shape is the first pack's; every other pack is compared to it
	// by position, because position is the only thing packs agree on.
	const counts = [...new Set(packs.map((p) => p.keys.length))];
	const divergent = [];
	if (packs.length > 1) {
		const base = packs[0];
		for (const pack of packs.slice(1)) {
			if (pack.keys.length !== base.keys.length) {
				divergent.push({ pack: pack.id, reason: "slot count " + pack.keys.length + " vs " + base.keys.length + " in " + base.id });
			}
		}
	}

	return {
		pluginVersion: manifest.version,
		packs,
		slotCount: packs.length > 0 ? packs[0].keys.length : 0,
		consistent: counts.length <= 1,
		divergent
	};
}

/**
 * The slot table for one reference pack: position, semantic name, and that pack's
 * key at that position.
 *
 * `unnamed` lists positions the label table does not cover — a plugin that grew a
 * slot. The gate surfaces that rather than comparing an unnamed pair.
 */
export function slotTable(repo, referenceIds) {
	const live = readPluginSlots(repo);
	const wanted = Array.isArray(referenceIds) ? referenceIds.filter((id) => typeof id === "string") : [];
	const free = wanted.length === 0;
	const refs = free ? [] : live.packs.filter((p) => wanted.includes(p.id));
	if (!free && refs.length === 0) {
		return {
			ok: false,
			error: "no reference pack found among " + wanted.join(", ")
				+ "; installed: " + live.packs.map((p) => p.id).join(", "),
			live
		};
	}

	const base = free ? (live.packs.length > 0 ? live.packs[0] : null) : refs[0];
	const slotCount = base === null ? SLOT_NAMES.length : base.keys.length;
	const slots = [];
	for (let i = 0; i < slotCount; i += 1) {
		const name = SLOT_NAMES[i] === undefined ? null : SLOT_NAMES[i];
		const own = base !== null && base.toggles[i] !== undefined ? base.toggles[i] : null;
		const row = {
			position: i + 1,
			slot: name,
			// Free creation has no reference pack keys: the semantic slot name (or
			// a positional fallback for a brand-new unnamed slot) is the identity.
			key: free ? (name === null ? "slot-" + (i + 1) : name) : refs[0].keys[i],
			label: own === null ? "" : own.label,
			en: own === null ? "" : own.en,
			group: own === null ? "" : own.group,
			def: own === null ? null : own.def,
			perReference: {}
		};
		for (const ref of refs) {
			row.perReference[ref.id] = ref.keys[i] === undefined ? null : ref.keys[i];
		}
		slots.push(row);
	}

	return {
		ok: true,
		free: free,
		pluginVersion: live.pluginVersion,
		slotCount: slotCount,
		unnamed: slots.filter((s) => s.slot === null).map((s) => ({
			position: s.position,
			key: s.key,
			label: s.label,
			en: s.en,
			group: s.group,
			def: s.def
		})),
		retired: SLOT_NAMES.length > slotCount ? SLOT_NAMES.slice(slotCount) : [],
		consistent: live.consistent,
		divergent: live.divergent,
		slots,
		references: refs.map((r) => ({ id: r.id, name: r.name })),
		live
	};
}

/**
 * A fingerprint of the plugin's SLOT STRUCTURE — the slot count and every key, in
 * order. Deliberately NOT the plugin version.
 *
 * The version is metadata, not structure. A plugin release that changes only CSS,
 * fixes a bug or bumps a number leaves the slot set identical, and a pack
 * approved against it is still valid — the user's rule is "only a slot appearing
 * or disappearing reopens the gate". Including the version here made every
 * release look like a structural change: measured on 2026-12-20, the plugin moved
 * 0.36.32 → 0.36.35 with `count` and `keys` byte-identical, and the gate refused
 * anyway, blocking a pack that had not changed at all.
 *
 * The version is recorded separately (`pluginVersionAtApproval`) so a report can
 * still say which release an approval was made against.
 */
export function structureFingerprint(repo, referenceIds) {
	const table = slotTable(repo, referenceIds);
	if (!table.ok) return null;
	const keys = table.free
		? table.slots.map((s) => (s.slot === null ? "slot-" + s.position : s.slot))
		: table.slots.map((s) => s.perReference[referenceIds[0]]);
	return JSON.stringify({
		count: table.slotCount,
		keys
	});
}
