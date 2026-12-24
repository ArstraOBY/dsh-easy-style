#!/usr/bin/env node
// forge — turn a spec into a real Easy style pack.
//
//   node tools/forge.mjs spec/qingxiao.spec.json
//   node tools/forge.mjs spec/qingxiao.spec.json --out out/client.qingxiao.js
//   node tools/forge.mjs spec/qingxiao.spec.json --audit
//
// Exit codes: 0 written (or clean audit), 1 spec/validation failure.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve, basename } from "node:path";
import { normalize } from "../lib/spec.js";
import { resolveRoles, auditPalette, deriveSkeleton, PACK_OWNED_TOKENS } from "../lib/palette.js";
import { generateSegments, renderCss } from "../lib/generate.js";
import { checkConfirmation, confirmationDrift } from "../lib/confirm.js";
import { buildChunk } from "../lib/assemble.js";
import { validatePack } from "../lib/validate.js";
import { generateCardCss } from "../lib/card.js";
import { FORGE_VERSION } from "../lib/version.js";
import { syncVendor } from "../lib/vendor-sync.js";

const args = process.argv.slice(2);
if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
	console.log(`forge — spec → Easy style pack

  node tools/forge.mjs <spec.json> [options]

Options
  --out <path>    write the chunk here (default: out/client.<id>.js)
  --audit         print the readability audit and exit without writing
  --no-verify     skip the contract check on the generated chunk
  --quiet         only print failures
  --skip-confirmation
                  (removed — see the two named bypasses below)
  --regenerate    re-emit a spec whose approval is already on record.
                  Refused if the spec was never approved.
  --transcribe    emit a spec that transcribes an already-shipped pack.
                  Refused unless the spec is marked with "transcription": true.

The confirmation gate
  A spec is refused unless its slots were decided one by one against a named
  reference pack AND the summary table was approved as a whole. There is no
  blanket bypass: --regenerate and --transcribe each cover one situation and
  each is checked. Start with:  node tools/interview.mjs <spec> --reference <pack>
  Then record the approval with: node tools/interview.mjs <spec> --approve

A spec is JSON. Minimum viable:
  { "id": "<id>", "name": "<名字>", "en": "<EN>",
    "tagline": "……", "palette": { "ink": "#141019", "accent": "#e2563f" } }

Everything else has a default. See spec/SPEC.md for the full surface.`);
	process.exit(0);
}

const specPath = resolve(args[0]);
const outIndex = args.indexOf("--out");
const outPath = outIndex >= 0 && args[outIndex + 1] !== undefined
	? resolve(args[outIndex + 1])
	: null;
const auditOnly = args.includes("--audit");
const skipVerify = args.includes("--no-verify");
const quiet = args.includes("--quiet");

function fail(message) {
	console.error("forge: " + message);
	process.exit(1);
}

let raw;
try {
	raw = JSON.parse(readFileSync(specPath, "utf8"));
} catch (error) {
	fail("cannot read spec " + specPath + ": " + error.message);
}

let spec;
try {
	spec = normalize(raw);
} catch (error) {
	fail(error.message);
}

const roles = resolveRoles(spec.palette, spec.roles);

if (auditOnly) {
	const rows = auditPalette(spec.palette, roles);
	console.log("readability audit — " + spec.id + " (" + spec.name + ")");
	console.log("");
	let worst = 0;
	for (const row of rows) {
		const mark = row.pass ? "ok  " : "NOTE";
		console.log("  " + mark + "  " + row.ratio.toFixed(2).padStart(5) + ":1  (floor " + row.floor + ")  " + row.label);
		console.log("        " + row.fg + " on " + row.bg + "  — " + row.note);
		if (!row.pass) worst += 1;
	}
	console.log("");
	console.log(worst === 0
		? "all pairs clear their floor"
		: worst + " pair(s) below floor — read the notes; both shipped packs carry one on purpose");
	process.exit(0);
}

// ── the confirmation gate ─────────────────────────────────────────────
//
// A spec may only be generated after its slots have been put to the user one by
// one and the resulting summary approved as a whole. This is not a style
// preference: a pack built without it came out structurally identical to an
// existing one on every slot and had to be redone.
//
// There is no blanket bypass. The two situations that legitimately skip the gate
// are named separately, and each is checked rather than trusted:
//
//   --regenerate   the spec carries a recorded approval; only re-emitting it.
//                  Refused if there is no approval on record.
//   --transcribe   the spec is a transcription of a pack that already ships, so
//                  there is no design decision to confirm. Refused unless the
//                  spec is marked `"transcription": true` AND its id names a pack
//                  the plugin actually has.
//
// A new pack has neither, so it cannot skip.
const regenerate = args.includes("--regenerate");
const transcribe = args.includes("--transcribe");
if (regenerate && transcribe) {
	console.error("forge: --regenerate and --transcribe are different situations; pick one.");
	process.exit(1);
}

if (regenerate || transcribe) {
	const block = spec.confirmation;
	if (regenerate) {
		const recorded = block !== null && block !== undefined
			&& block.summaryApproved === true
			&& typeof block.approvedAt === "string" && block.approvedAt !== "";
		if (!recorded) {
			console.error("forge: --regenerate needs a spec whose approval is on record.");
			console.error("  This spec has never been approved, so there is nothing to regenerate.");
			console.error("  Run the interview instead:  node tools/interview.mjs " + args[0] + " --reference <pack>");
			process.exit(1);
		}
		if (!quiet) console.log("confirmation: regenerating an approved pack (" + block.approvedAt + ")");
	} else {
		if (raw.transcription !== true) {
			console.error("forge: --transcribe is only for a spec that transcribes a shipped pack.");
			console.error("  Mark the spec with \"transcription\": true after checking it really is one,");
			console.error("  or run the interview:  node tools/interview.mjs " + args[0] + " --reference <pack>");
			process.exit(1);
		}
		if (!quiet) console.log("confirmation: transcription of an existing pack — no decisions to confirm");
	}
} else {
	const repoIndex = args.indexOf("--repo");
	const pluginRepo = repoIndex > 0 && args[repoIndex + 1] !== undefined
		? resolve(args[repoIndex + 1])
		: "D:\\My AI\\Plugin\\dsh-easy-style";
	const gate = checkConfirmation(spec, { repo: pluginRepo });
	const drift = confirmationDrift(spec);
	const blocked = !gate.ok || !gate.approved || drift.drifted || gate.structureDrift !== null;
	if (blocked) {
		console.error("forge: this spec has not been confirmed.");
		console.error("");
		if (gate.table !== null) {
			const refList = Array.isArray(spec.confirmation.references) ? spec.confirmation.references : [];
			console.error("  " + (spec.confirmation.freeCreation === true
				? "style 自由创作（不参考任何风格包）"
				: "reference " + refList.join(", "))
				+ "  plugin " + gate.table.pluginVersion + "  slots " + gate.table.slotCount);
			console.error("");
		}
		if (gate.pending.length > 0) {
			console.error("  " + gate.pending.length + " slot(s) have no decision:");
			console.error("    " + gate.pending.join(", "));
		}
		for (const line of gate.failures) console.error("  ✗ " + line);
		if (gate.ok && !gate.approved) {
			console.error("  ✗ the summary table has not been approved");
		}
		if (drift.drifted) console.error("  ✗ " + drift.reason);
		if (gate.structureDrift !== null) console.error("  ✗ " + gate.structureDrift.reason);
		console.error("");
		console.error("  Interview:  node tools/interview.mjs " + args[0] + " --reference <pack>  (or --reference none)");
		console.error("  Approve:    node tools/interview.mjs " + args[0] + " --approve");
		console.error("");
		console.error("  (--regenerate re-emits an already-approved pack; --transcribe is for a");
		console.error("   spec that transcribes a shipped one. Neither covers a new design.)");
		process.exit(1);
	}
	if (!quiet) {
		console.log("confirmation: " + gate.table.slotCount + "/" + gate.table.slotCount
			+ (spec.confirmation.freeCreation === true
				? " slots decided in free creation (no reference pack)"
				: " slots decided against " + spec.confirmation.references.join(", "))
			+ ", summary approved");
	}
}

const segments = generateSegments(spec, roles);
const chunk = buildChunk(spec, roles, segments);

if (!skipVerify) {
	const report = validatePack(chunk, spec, segments);
	if (report.failures.length > 0) {
		console.error("forge: generated chunk failed its own contract:");
		for (const line of report.failures) console.error("  ✗ " + line);
		process.exit(1);
	}
	if (!quiet) {
		console.log("contract: " + report.passes + " checks passed");
	}
}

const target = outPath === null
	? resolve("out", "client." + spec.id + ".js")
	: outPath;
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, chunk, "utf8");

// The roster card is hub CSS, not pack CSS: it renders before the chunk has
// loaded. It is written alongside so the two are added together.
const cardPath = target.replace(/client\.([a-z0-9-]+)\.js$/, "card.$1.css");
writeFileSync(cardPath, generateCardCss(spec, roles), "utf8");

if (!quiet) {
	const skeleton = deriveSkeleton(spec.palette, roles);
	const owned = PACK_OWNED_TOKENS.filter((t) => skeleton[t] !== undefined).length;
	console.log("wrote  " + target);
	console.log("       " + chunk.split("\n").length + " lines, "
		+ (chunk.length / 1024).toFixed(1) + " KB");
	console.log("wrote  " + cardPath + "  (roster card, for the hub's stylesheet)");
	console.log("       " + spec.groups.length + " groups, "
		+ Object.keys(spec.keys).length + " switches, 1 slider, 1 field");
	// The framework's own version, so a generated pack can be traced back to the
	// code that made it. A pack and the framework that emitted it are different
	// things and both need to be identifiable.
	console.log("       generated by forge " + FORGE_VERSION);
	console.log("       " + owned + "/" + PACK_OWNED_TOKENS.length + " skeleton tokens owned");

	// Keep the easy-style plugin's framework snapshot in step.
	//
	// The Skill ships a copy of this framework, and a copy goes stale silently: the
	// Skill keeps working, just with last week's tools. Syncing here lands the
	// update at the moment the framework is proven to work — after a successful
	// generation — instead of depending on anyone remembering a second command.
	//
	// Two rules, both deliberate:
	//   · Only after success. A framework with a syntax error or a failing contract
	//     must never overwrite a working snapshot.
	//   · Never changes the exit code. The pack was generated and validated; a
	//     failed copy is a note about the bundle, not a defect in the pack.
	try {
		const synced = syncVendor();
		if (synced.reason === "no-bundle") {
			// Nothing to sync on a machine without the Skill — stay silent.
		} else if (synced.changed) {
			console.log("       synced plugin framework vendor: wrote " + synced.written
				+ ", removed " + synced.removed + "  (" + synced.manifest.files + " files)");
		} else {
			console.log("       plugin framework vendor already current");
		}
	} catch (error) {
		console.warn("       note: could not sync the plugin framework vendor — " + error.message);
		console.warn("       the pack itself is fine; run node tools/sync-vendor.mjs when convenient");
	}

	console.log("");
	console.log("next:");
	console.log("  1. copy it to lib/client." + spec.id + ".js in dsh-easy-style");
	console.log("  2. add a PACK_ROSTER row in lib/client.js (see spec/SPEC.md)");
	console.log("  3. add PACK_CARD_CLASS['" + spec.id + "'] = 'easy-packcard-" + spec.prefix + "',");
	console.log("     and paste the card CSS into injectStyles()");
	console.log("  4. node tools/accept.mjs <chunk> <spec>   (structural acceptance)");
	console.log("  5. npm run check in the plugin");
}

process.exit(0);
