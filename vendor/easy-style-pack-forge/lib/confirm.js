// The confirmation gate: a pack cannot be generated until its design decisions
// have been put to the user, slot by slot, against an explicit reference pack,
// and approved as a whole.
//
// Three things this file learned the hard way, each now enforced:
//
//   1. The slot list comes from the INSTALLED PLUGIN, not from a constant. A
//      hardcoded "23 slots" went stale while the plugin moved through 0.36.31 and
//      0.36.32, and the gate kept asking about a shape that no longer existed.
//
//   2. Identity is a SLOT (an ordered capability), not a key name. 清宵's
//      `swordLight`, 赛博朋克's `hazard` and 冰皇's `aurora` are the same slot;
//      comparing key names across packs finds no relationship at all.
//
//   3. A reference pack must be named explicitly, per slot. "Keep" is meaningless
//      without "keep relative to what", and a default reference would let the
//      whole step be skipped by inattention.
//
// Colour changes do not reopen an approved gate; a slot appearing or disappearing
// does. That split is deliberate: repainting a pack is not a design decision, but
// a pack that silently gained a switch is.

import { slotTable, structureFingerprint } from "./slots.js";

export const CONFIRMATION_VERSION = 2;

const DECISION_KINDS = ["keep", "custom", "diff", "original"];

function isObj(v) {
	return v !== null && typeof v === "object" && !Array.isArray(v);
}

/**
 * Validate a spec's `confirmation` block against the installed plugin.
 *
 * Two questions, kept separate on purpose:
 *   `ok`       — is every slot decided, against a named reference, with usable answers?
 *                This is what `--approve` checks before recording.
 *   `approved` — has the whole-list summary been signed off?
 *                This is what `forge` checks before generating.
 *
 * `structureDrift` is the third question: has the plugin's slot shape changed
 * since approval? That one reopens the gate even though nothing in the spec moved.
 */
export function checkConfirmation(spec, options) {
	const repo = options === undefined || options.repo === undefined ? null : options.repo;
	const failures = [];

	const block = spec.confirmation;
	if (!isObj(block)) {
		return {
			ok: false,
			approved: false,
			pending: [],
			failures: ["spec.confirmation is missing — run the interview before generating"],
			structureDrift: null,
			table: null
		};
	}

	if (block.version !== CONFIRMATION_VERSION) {
		failures.push("spec.confirmation.version must be " + CONFIRMATION_VERSION
			+ " (found " + JSON.stringify(block.version) + "); re-run the interview");
	}

	// ── the reference pack, named explicitly ──
	// One or more pack ids from the installed plugin. No default: a default would
	// be silently accepted by anyone who did not read the flag.
	const refs = Array.isArray(block.references) ? block.references.filter((r) => typeof r === "string") : [];
	const freeCreation = block.freeCreation === true;
	if (freeCreation && refs.length > 0) {
		failures.push("spec.confirmation.freeCreation must not be combined with references (free creation has no reference pack)");
	}
	if (refs.length === 0 && !freeCreation) {
		failures.push("spec.confirmation.references must name at least one reference pack (e.g. [\"qingxiao\"]) — or set freeCreation: true for 自由创作");
	}

	if (repo === null) {
		failures.push("checkConfirmation needs { repo } — the slot list is read from the installed plugin");
		return { ok: false, approved: false, pending: [], failures, structureDrift: null, table: null };
	}

	if (refs.length === 0 && !freeCreation) {
		return { ok: false, approved: false, pending: [], failures, structureDrift: null, table: null };
	}

	const table = slotTable(repo, refs);
	if (!table.ok) {
		failures.push(table.error);
		return { ok: false, approved: false, pending: [], failures, structureDrift: null, table: null };
	}

	if (!table.consistent) {
		failures.push("the installed packs disagree about their slot count: "
			+ table.divergent.map((d) => d.pack + " " + d.reason).join("; "));
	}

	// ── the slot set, from the plugin ──
	const slots = table.slots;
	const pending = [];
	const decisions = isObj(block.decisions) ? block.decisions : {};

	for (const row of slots) {
		const name = row.slot;
		if (name === null) {
			// A position the label table does not cover: the plugin grew a slot.
			// Report it with the pack's own wording so a name can be written from the
			// message alone, without opening the chunk.
			failures.push("slot " + row.position + " (" + row.key + ") has no semantic name yet"
				+ describeOwnWording(row)
				+ " — add it to SLOT_NAMES in lib/slots.js, then decide it");
			continue;
		}
		const entry = decisions[name];
		if (!isObj(entry)) { pending.push(name); continue; }
		if (!DECISION_KINDS.includes(entry.kind)) {
			failures.push("confirmation.decisions." + name + ".kind must be one of " + DECISION_KINDS.join(" | "));
			continue;
		}
		if (entry.kind === "original" && (typeof entry.note !== "string" || entry.note.trim() === "")) {
			failures.push("confirmation.decisions." + name + " is «original» and needs a note describing the target pack's existing effect");
			continue;
		}
		if (entry.kind !== "keep" && (typeof entry.note !== "string" || entry.note.trim() === "")) {
			failures.push("confirmation.decisions." + name + " is «" + entry.kind + "» and needs a note saying what");
			continue;
		}
		// `keep` must say which reference it keeps to. With several references the
		// answer differs per slot, so it cannot be a single global choice.
		if (entry.kind === "keep") {
			if (freeCreation) {
				failures.push("confirmation.decisions." + name + " is «keep» but free creation has no reference pack — use «custom» or «diff»");
				continue;
			}
			const against = typeof entry.against === "string" ? entry.against : "";
			if (against === "") {
				failures.push("confirmation.decisions." + name + " is «keep» and must name its reference in `against`");
			} else if (!refs.includes(against)) {
				failures.push("confirmation.decisions." + name + ".against «" + against + "» is not one of the declared references");
			}
		}
	}

	// Decisions for slots the plugin no longer has: stale answers, worth saying out
	// loud rather than leaving in the file to confuse the next reader.
	const liveNames = new Set(slots.map((s) => s.slot).filter((n) => n !== null));
	const stale = Object.keys(decisions).filter((k) => !liveNames.has(k));
	if (stale.length > 0) {
		failures.push("confirmation.decisions names " + stale.length + " slot(s) the plugin no longer has: "
			+ stale.join(", "));
	}

	const approved = block.summaryApproved === true
		&& typeof block.approvedAt === "string" && block.approvedAt !== "";

	// ── structure drift ──
	// The plugin's SLOT SHAPE, compared to what was approved. A colour edit does not
	// touch this; a slot added, removed or renamed does. The plugin version is not
	// part of the comparison — see `structureFingerprint` for why.
	let structureDrift = null;
	if (typeof block.structure === "string" && block.structure !== "") {
		const now = structureFingerprint(repo, refs);
		if (now !== null && now !== block.structure) {
			const was = safeParse(block.structure);
			const is = safeParse(now);
			const added = is === null || was === null ? [] : is.keys.filter((k) => !was.keys.includes(k));
			const removed = is === null || was === null ? [] : was.keys.filter((k) => !is.keys.includes(k));
			const countChanged = was !== null && is !== null && was.count !== is.count;
			structureDrift = {
				drifted: true,
				from: was === null ? "?" : String(was.count),
				to: is === null ? "?" : String(is.count),
				added,
				removed,
				reason: added.length > 0 || removed.length > 0
					? "the plugin's slot set changed since approval"
						+ (added.length > 0 ? " (added: " + added.join(", ") + ")" : "")
						+ (removed.length > 0 ? " (removed: " + removed.join(", ") + ")" : "")
					: countChanged
						? "the plugin's slot count changed since approval (" + was.count + " → " + is.count + ")"
						: "the plugin's slot keys changed since approval"
			};
		}
	}

	return {
		ok: failures.length === 0 && pending.length === 0,
		approved,
		pending,
		failures,
		structureDrift,
		freeCreation,
		table
	};
}

function safeParse(text) {
	try { return JSON.parse(text); } catch (e) { return null; }
}

/**
 * The plugin's own wording for a slot, as a parenthetical.
 *
 * Only used when a position has no semantic name yet: the author has to invent
 * one, and "第 24 项" alone says nothing about what to call it. The pack's label,
 * English name and group are what a person actually names it from.
 */
function describeOwnWording(row) {
	const bits = [];
	if (row.label !== "") bits.push("「" + row.label + "」");
	if (row.en !== "") bits.push(row.en);
	if (row.group !== "") bits.push("分组 " + row.group);
	if (row.def !== null && row.def !== undefined) bits.push("默认" + (row.def ? "开" : "关"));
	return bits.length === 0 ? "" : " — 插件里叫 " + bits.join(" / ");
}

/**
 * A fingerprint of the DESIGN decisions in a spec.
 *
 * Deliberately excludes the palette and copy: those are repaints, and the user's
 * rule is that a repaint does not reopen the gate. What it does include is the
 * design axes and the per-slot decisions — the things a person actually chose.
 */
export function designFingerprint(spec) {
	const block = spec.confirmation;
	const relevant = {
		design: spec.design,
		enabled: spec.enabled,
		keys: spec.keys,
		decisions: isObj(block) && isObj(block.decisions)
			? Object.keys(block.decisions).sort().map((k) => ({
				slot: k,
				kind: block.decisions[k].kind,
				against: block.decisions[k].against === undefined ? null : block.decisions[k].against,
				note: block.decisions[k].note === undefined ? "" : block.decisions[k].note
			}))
			: []
	};
	const stable = (value) => {
		if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
		if (isObj(value)) {
			return "{" + Object.keys(value).sort().map((k) => JSON.stringify(k) + ":" + stable(value[k])).join(",") + "}";
		}
		return JSON.stringify(value === undefined ? null : value);
	};
	return stable(relevant);
}

/**
 * Did a design decision change after approval?
 *
 * Palette and copy edits are intentionally NOT drift. A colour change is a
 * repaint; a changed decision is a different pack.
 */
export function confirmationDrift(spec) {
	const block = spec.confirmation;
	if (!isObj(block) || typeof block.fingerprint !== "string") {
		return { drifted: false, reason: "no design fingerprint recorded" };
	}
	const now = designFingerprint(spec);
	if (now === block.fingerprint) return { drifted: false, reason: "unchanged" };
	return { drifted: true, reason: "a design decision changed after the summary was approved" };
}
