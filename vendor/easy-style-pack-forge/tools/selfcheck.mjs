// The framework's own self-checks.
//
// These are not about a pack — they are about the framework staying internally
// consistent. Each one corresponds to a way the tooling has actually drifted:
//
//   1. `SLOT_NAMES` and `describeSlot` are two hand-maintained lists. A slot named
//      in one and missing from the other produces a description attached to the
//      wrong slot, which is worse than no description: the user is asked about a
//      capability using someone else's wording.
//   2. The confirmation gate must stay reachable — a spec that cannot be approved
//      is a framework that cannot be used.
//   3. The two named bypasses must not overlap with the gate: a new pack has to
//      have no way through.
//
// Run with:  node tools/selfcheck.mjs

import { SLOT_NAMES } from "../lib/slots.js";
import { describeSlot } from "../lib/describe.js";
import { FORGE_VERSION, FORGE_HISTORY } from "../lib/version.js";
import { GROUP_ORDER } from "../lib/spec.js";
import { expectedVendor, DEFAULT_VENDOR_DEST } from "../lib/vendor-manifest.js";
import { motifContract } from "../lib/motif-contract.js";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const failures = [];
const passes = [];
const check = (label, ok, detail) => {
	if (ok) passes.push(label);
	else failures.push(label + (detail === undefined ? "" : " — " + detail));
};

// A spec good enough for `describeSlot` to run; the checks are about coverage,
// not about any particular pack's answers.
const probe = {
	design: {
		topEdge: "hairline", hover: "single", buttonMotion: "breath", logoMotion: "aura",
		edges: "chamfer", type: "serif", spin: "linear", tempo: "slow",
		rowMark: "wash", light: "glow", reveal: "sweep", extras: []
	},
	palette: {},
	copy: { dockGlyph: "◆", sendHint: "SEND" },
	fontImports: []
};

// ── 1. every named slot has its own description ──
const GENERIC = "这套风格的一项外观。";
{
	const generic = [];
	for (const slot of SLOT_NAMES) {
		const text = describeSlot(slot, probe);
		if (text === GENERIC || text.trim() === "") generic.push(slot);
	}
	check("every slot in SLOT_NAMES has its own description", generic.length === 0,
		"falling back to the generic line: " + generic.join(", "));
}

// ── 2. the slot list has no duplicates and no blanks ──
{
	check("SLOT_NAMES has no duplicate entries",
		new Set(SLOT_NAMES).size === SLOT_NAMES.length,
		SLOT_NAMES.filter((s, i) => SLOT_NAMES.indexOf(s) !== i).join(", "));
	check("SLOT_NAMES has no blank entries",
		SLOT_NAMES.every((s) => typeof s === "string" && s.trim() !== ""));
}

// ── 3. the six baseline groups are declared ──
{
	check("the six baseline groups are declared",
		GROUP_ORDER.length === 6
			&& ["base", "overlay", "sidebar", "chat", "notice", "motion"].every((g) => GROUP_ORDER.includes(g)),
		GROUP_ORDER.join(", "));
}

// ── 4. the version is stated and its history is not empty ──
{
	check("FORGE_VERSION is a semver triple",
		/^\d+\.\d+\.\d+$/.test(FORGE_VERSION), FORGE_VERSION);
	check("FORGE_HISTORY documents the current version",
		FORGE_HISTORY.some((entry) => entry.version === FORGE_VERSION),
		"history top: " + (FORGE_HISTORY[0] === undefined ? "empty" : FORGE_HISTORY[0].version));
	check("every history entry has at least one change",
		FORGE_HISTORY.every((entry) => Array.isArray(entry.changes) && entry.changes.length > 0));
}

// ── 5. describeSlot survives a bare spec ──
// The interview runs `describeSlot` on a spec that may be only half written; a
// throw there would make the tool unusable exactly when it is needed.
{
	let threw = null;
	try {
		for (const slot of SLOT_NAMES) describeSlot(slot, { design: {}, palette: {}, copy: {} });
	} catch (error) {
		threw = error.message;
	}
	check("describeSlot survives a spec with no design block", threw === null, threw);
}

// ── 5b. embedded material-collector Skill stays in step with its source ──
{
	const embedded = join(process.cwd(), "integrations", "material-collector");
	const pkgPath = join(embedded, "package.json");
	const vendorPath = join(embedded, "VENDOR.json");
	const modePath = join(embedded, "FRAMEWORK_MODE.md");
	check("the material-collector Skill is embedded in the framework",
		existsSync(pkgPath) && existsSync(join(embedded, "SKILL.md")),
		"missing integrations/material-collector — run: node tools/sync-material-skill.mjs");
	if (existsSync(pkgPath)) {
		const have = JSON.parse(readFileSync(pkgPath, "utf8")).version;
		const recorded = existsSync(vendorPath) ? JSON.parse(readFileSync(vendorPath, "utf8")).version : null;
		check("the embedded material-collector Skill records its version", recorded === have,
			"VENDOR " + recorded + " vs package " + have);
		check("the embedded material-collector Skill carries the framework-call override",
			readFileSync(join(embedded, "SKILL.md"), "utf8").includes("框架调用模式（easy-style-pack-forge") && existsSync(modePath));
		const sourcePkg = "D:\\My AI\\DSH_X\\ArstraOBY-Studio-Skills\\skills\\material-collector\\package.json";
		if (existsSync(sourcePkg)) {
			const want = JSON.parse(readFileSync(sourcePkg, "utf8")).version;
			check("the embedded material-collector Skill matches its source version", have === want,
				"embedded " + have + " vs source " + want + " — run: node tools/sync-material-skill.mjs");
		}
	}
}

// ── 6. the easy-style plugin's vendor snapshot matches this framework ──
//
// `vendor/` is a copy, not a link: editing the framework changes nothing in the
// plugin until `sync-vendor.mjs` runs. Forgetting that is the default failure
// mode, and it is silent — the plugin keeps working, just with last week's tools.
// Checking it here means the drift surfaces the next time anyone runs selfcheck,
// rather than the next time someone wonders why a fix did not take effect.
{
	const target = join(DEFAULT_VENDOR_DEST, "VENDOR.json");
	if (!existsSync(target)) {
		check("the easy-style plugin's vendor snapshot matches this framework", false,
			"missing " + target + " — run: node tools/sync-vendor.mjs");
	} else {
		const have = JSON.parse(readFileSync(target, "utf8"));
		const want = expectedVendor().manifest;
		const sameVersion = have.version === want.version;
		const sameCount = have.files === want.files;
		check("the easy-style plugin's vendor snapshot matches this framework", sameVersion && sameCount,
			"vendor has " + have.version + " / " + have.files + " files, framework is "
				+ want.version + " / " + want.files + " files — run: node tools/sync-vendor.mjs");
	}
}

// ── 6b. the easy-style plugin embeds the Skill documents ──
{
	const pluginSkillMd = "D:\\My AI\\Plugin\\dsh-easy-style\\skills\\easy-style-pack-forge\\SKILL.md";
	const skillText = existsSync(pluginSkillMd) ? readFileSync(pluginSkillMd, "utf8") : "";
	check("the easy-style plugin embeds the easy-style-pack-forge Skill",
		skillText.includes("风格包创作框架") && skillText.includes("github.com/ArstraOBY/dsh-easy-style"),
		"missing or unlinked " + pluginSkillMd);
}

// ── 7. the generator emits the three portalled-surface variables ──
//
// The settings dialog and the account menu are portals outside the shell frame,
// so the full-screen plate never reaches them; the hub paints them from
// `--easy-surface-base` / `-plate` / `-menu-plate` and falls back to the host's
// grey when they are missing. Those three lines were hand-added to the shipped
// packs and the generator never produced them, so every new pack came out with a
// grey settings page — the defect that surfaced on 蕾米埃尔.
//
// This generates from a real spec (the probe above has no palette, and role
// derivation needs one) so the check exercises the same path a pack does.
{
	const { generateSegments, renderCss } = await import("../lib/generate.js");
	const { resolveRoles } = await import("../lib/palette.js");
	const { normalize } = await import("../lib/spec.js");
	const sample = normalize({
		id: "selfcheck",
		name: "自检",
		en: "SELFCHECK",
		tagline: "只用于框架自检",
		prefix: "sc",
		identity: { glyphs: { main: "◈" } },
		palette: { ink: "#0d0a16", accent: "#f08cae", accent3: "#8f7fd4" }
	});
	// `renderCss` takes the guard renderer as its second argument; here it only has
	// to produce a readable selector, so the key is prefixed to the selector.
	const guard = (key, selector) => 'body[data-easy-pack="selfcheck"]:not(.easy-off-' + key + ") " + selector;
	const css = renderCss(generateSegments(sample, resolveRoles(sample.palette, sample.roles)), guard);
	for (const name of ["--easy-surface-base", "--easy-surface-plate", "--easy-surface-menu-plate"]) {
		check("the generator emits " + name, css.includes(name),
			"missing from the generated CSS — the settings dialog and account menu will fall back to the host's grey");
	}
	{
		const base = /--easy-surface-base:\s*([^;]+);/.exec(css);
		const menu = /--easy-surface-menu-plate:\s*([^;]+);/.exec(css);
		check("the generated surface base is opaque for fixed hub cards",
			base !== null && /^#[0-9a-f]{6}$/i.test(base[1].trim()),
			base === null ? "missing --easy-surface-base" : base[1].trim());
		check("the generated menu plate supplies the HoverCard material",
			menu !== null && /radial-gradient/.test(menu[1]) && /linear-gradient/.test(menu[1]),
			menu === null ? "missing --easy-surface-menu-plate" : menu[1].slice(0, 80));
	}
}

// ── 8. every pack locks the colour scheme, and a light ink is refused ──
//
// The rule is "a pack owns its ink": letting the host's light theme through made
// the pack's text colours lose contrast on the host's ink and pushed the panel
// surfaces back to host grey. So `darkLock` is always on, and a light `ink` is an
// error rather than a silent opt-out.
{
	const { normalize } = await import("../lib/spec.js");
	const dark = normalize({
		id: "darkprobe", name: "暗", en: "DARK", tagline: "t", prefix: "dp",
		identity: { glyphs: { main: "◈" } },
		palette: { ink: "#0d0a16", accent: "#f08cae" }
	});
	check("a pack always locks the colour scheme", dark.enabled.darkLock === true,
		"enabled.darkLock is " + JSON.stringify(dark.enabled.darkLock));

	// A spec that explicitly asks for darkLock off must not get it: the switch is
	// part of the pack's declared surface, but its value is not negotiable.
	const asked = normalize({
		id: "optout", name: "退", en: "OPT", tagline: "t", prefix: "op",
		identity: { glyphs: { main: "◈" } },
		palette: { ink: "#0d0a16", accent: "#f08cae" },
		enabled: { darkLock: false }
	});
	check("a spec cannot turn darkLock off", asked.enabled.darkLock === true,
		"enabled.darkLock came back as " + JSON.stringify(asked.enabled.darkLock));

	let refused = false;
	let message = "";
	try {
		normalize({
			id: "lightprobe", name: "浅", en: "LIGHT", tagline: "t", prefix: "lp",
			identity: { glyphs: { main: "◈" } },
			palette: { ink: "#f0f4f8", accent: "#3366cc" }
		});
	} catch (error) {
		refused = true;
		message = error.message;
	}
	check("a light palette.ink is refused", refused && message.includes("too light"), message);
}

// ── 9. the plate contract: one name, one geometry, declared glow ──
//
// Three things a new pack must get right, each of which used to be free-form:
//
//   · the control is called 底板 / 底板不透明度 / PLATE OPACITY everywhere, and
//     stores under `plateOpacity`. It used to allow `paperOpacity`, which meant
//     the same control had three names and a rename silently reset every user's
//     saved value.
//   · the radial geometry is fixed; only the glow varies. Measured across the
//     shipped packs, geometry and stops were already identical — only the alphas
//     differed, so they became `surfaceGlow`.
//   · `surfaceGlow` is bounded. Below 0.02 the wash is invisible; above 0.40 the
//     panel stops reading as a surface.
{
	const { normalize } = await import("../lib/spec.js");
	const base = {
		id: "plateprobe", name: "底板探针", en: "PLATE", tagline: "t", prefix: "pp",
		identity: { glyphs: { main: "◈" } },
		palette: { ink: "#0d0a16", accent: "#f08cae" }
	};

	const plain = normalize({ ...base });
	check("the base-plate control is named 底板不透明度", plain.slider.label === "底板不透明度",
		plain.slider.label);
	check("the base-plate control stores under plateOpacity", plain.slider.key === "plateOpacity",
		plain.slider.key);

	// An old spec asking for `paperOpacity` must be refused, not silently renamed:
	// the key is the storage key, so accepting it would split the vocabulary again.
	let renamed = false;
	let renameMessage = "";
	try {
		normalize({ ...base, slider: { key: "paperOpacity" } });
	} catch (error) {
		renamed = true;
		renameMessage = error.message;
	}
	check("a spec cannot rename the base-plate control", renamed && renameMessage.includes("plateOpacity"),
		renameMessage);

	check("surfaceGlow defaults to 0.16", plain.surfaceGlow === 0.16, String(plain.surfaceGlow));

	let refused = false;
	let refusedMessage = "";
	try {
		normalize({ ...base, surfaceGlow: 0.9 });
	} catch (error) {
		refused = true;
		refusedMessage = error.message;
	}
	check("surfaceGlow outside 0.02-0.40 is refused", refused && refusedMessage.includes("surfaceGlow"),
		refusedMessage);
}

// ── 10. the capability matrix: installed packs and generated-only packs ──
//
// Two questions, and they are different:
//
//   `installed` — the plugin's own chunks. The framework has to keep up with what
//                 ships, so this is ground truth.
//   `generated` — chunks the framework emitted that the plugin does not have yet.
//                 A finished-but-uninstalled pack still has to satisfy the matrix,
//                 or the gap only shows up at install time.
//
// The check is not "every pack must have every capability" — a pack legitimately
// picks a subset. It is:
//   · the matrix must find capabilities at all (a pack with none means the
//     detector broke, not that the pack is minimal)
//   · every pack must carry the four things no pack can omit: the plate surfaces,
//     the scrollbar, the notices and the error alert
//
// Reported rather than silent: the run prints the per-pack coverage so a missing
// capability is visible without reading code.
{
	const { CAPABILITIES, capabilitiesOf, packSources } = await import("../lib/capabilities.js");
	const PLUGIN_LIB = "D:\\My AI\\Plugin\\dsh-easy-style\\lib";
	const OUT_DIR = "out";

	const packs = packSources(PLUGIN_LIB, OUT_DIR);
	check("the capability matrix found at least one pack", packs.size > 0,
		"looked in " + PLUGIN_LIB + " and " + OUT_DIR);

	// Every pack must carry these; they are not style choices.
	const REQUIRED = ["面板底板", "滚动条", "通知", "错误告警"];
	const rows = [];

	for (const [id, meta] of packs) {
		const source = readFileSync(meta.path, "utf8");
		const have = capabilitiesOf(source);
		rows.push({ id, source: meta.source, have });

		const missing = REQUIRED.filter((r) => !have.includes(r));
		check(id + " (" + meta.source + ") carries the required capabilities", missing.length === 0,
			"missing: " + missing.join(", "));
	}

	// Print the coverage so a gap is visible in the report, not only on failure.
	if (process.env.SELFCHECK_QUIET !== "1") {
		console.log("");
		console.log("  capability coverage");
		const labels = CAPABILITIES.map((c) => c[0]);
		const header = "    " + "".padEnd(16) + rows.map((r) => r.id.slice(0, 8).padEnd(10)).join("");
		console.log(header);
		for (const label of labels) {
			const cells = rows.map((r) => (r.have.includes(label) ? "✓" : "·").padEnd(10)).join("");
			// Only print a row if at least one pack has it — a capability nobody uses
			// is noise, and the axis table already documents what exists.
			if (cells.includes("✓")) console.log("    " + label.padEnd(16) + cells);
		}
		console.log("");
	}

	// A capability that was there and then vanished is the failure this matrix
	// exists to catch: an axis set in the spec whose branch stopped running. It
	// happened on 蕾米埃尔 — `reveal: bevel` won over `hover: single`, so the row
	// had no hover motion and nothing errored.
	//
	// The baseline is a committed snapshot of what each pack carried, so "lost"
	// means lost relative to a known-good state rather than relative to another
	// pack (which would forbid a pack from choosing a different subset).
	const baselinePath = "capability-baseline.json";
	if (existsSync(baselinePath)) {
		const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
		for (const row of rows) {
			const was = baseline[row.id];
			if (was === undefined) continue;
			const lost = was.filter((c) => !row.have.includes(c));
			check(row.id + " did not lose a capability", lost.length === 0,
				"lost: " + lost.join(", ") + " — an axis is set but its branch no longer emits");
		}
	}
}

// ── 11. the verification tools must not measure a degraded render ──
//
// Headless Chromium reports `prefers-reduced-motion: reduce` by default. Style
// packs now ignore that preference and always paint their effects, but the host's
// own surfaces can still be reduced in a headless capture — a screenshot or a
// computed-style probe taken without overriding the media feature would measure a
// different environment.
//
// That is exactly what happened: five screenshots were taken in the reduced-motion
// branch, every one looked flat, and the pack was blamed. The fix is a CDP call,
// not a launch flag — `--force-prefers-reduced-motion` is ignored by Edge 159.
//
// So every tool that drives CDP must override it.
{
	const { readdirSync } = await import("node:fs");
	const tools = readdirSync("tools").filter((f) => f.endsWith(".mjs"));
	const cdpTools = tools.filter((f) => {
		const src = readFileSync(join("tools", f), "utf8");
		return src.includes("--remote-debugging-port");
	});
	const missing = cdpTools.filter((f) => {
		const src = readFileSync(join("tools", f), "utf8");
		return !src.includes("Emulation.setEmulatedMedia");
	});
	check("every CDP tool overrides prefers-reduced-motion", missing.length === 0,
		"没有覆盖的: " + missing.join(", ") + " — 无头浏览器默认 reduce，量到的是降级态");
	check("no CDP tool relies on the ineffective launch flag", cdpTools
		// The checker names the flag in its own text; it is not a user of it.
		.filter((f) => f !== "selfcheck.mjs")
		.every((f) => {
		const src = readFileSync(join("tools", f), "utf8");
		return !src.includes("--force-prefers-reduced-motion");
		}), "Edge 159 忽略该 flag，必须用 Emulation.setEmulatedMedia");
}

// ── 12. the generated stylesheet is brace-balanced ──
//
// `validatePack` checks this per pack; this checks the same property from the
// framework side, so a broken generator fails selfcheck even before a spec is
// generated.
{
	const { generateSegments, renderCss } = await import("../lib/generate.js");
	const { normalize } = await import("../lib/spec.js");
	const { resolveRoles } = await import("../lib/palette.js");
	const { braceBalance } = await import("../lib/css-balance.js");

	const sample = normalize({
		id: "braceprobe", name: "括号探针", en: "BRACE", tagline: "t", prefix: "bp",
		identity: { glyphs: { main: "◈" } },
		palette: { ink: "#0d0a16", accent: "#f08cae" }
	});
	const css = renderCss(
		generateSegments(sample, resolveRoles(sample.palette, sample.roles)),
		(key, selector) => 'body[data-easy-pack="x"]:not(.easy-off-' + key + ") " + selector
	);
	const balance = braceBalance(css);
	check("the generator emits a brace-balanced stylesheet", balance.ok,
		balance.ok ? "" : balance.reason + " 于 " + JSON.stringify(balance.context.slice(0, 120)));
}

// ── 13. the generated chunk and validator agree on the tab/surface contract ──
//
// The 0.36.36 tab-material incident had two pack-side hazards: a pack that read
// the deleted `paperOpacity` key (so 0% never cleared the plate) and a pack that
// tried to paint dsh-context's `.lc-*` surfaces itself. The hub now owns those
// surfaces from `--easy-surface-base`; the generator and validator must keep
// future packs on that side of the boundary.
{
	const { normalize } = await import("../lib/spec.js");
	const { generateSegments } = await import("../lib/generate.js");
	const { buildChunk } = await import("../lib/assemble.js");
	const { resolveRoles } = await import("../lib/palette.js");
	const { validatePack } = await import("../lib/validate.js");

	const sample = normalize({
		id: "tabprobe", name: "Tab probe", en: "TAB", tagline: "t", prefix: "tp",
		identity: { glyphs: { main: "◈" } },
		palette: { ink: "#0d0a16", accent: "#f08cae", accent3: "#8f7fd4" }
	});
	const roles = resolveRoles(sample.palette, sample.roles);
	const segments = generateSegments(sample, roles);
	const chunk = buildChunk(sample, roles, segments);
	check("generated chunk reads plateOpacity in mount()",
		chunk.includes('api.value("plateOpacity")') && !chunk.includes('api.value("paperOpacity")'));
	check("generated chunk emits the three hub-owned surface variables",
		["--easy-surface-base", "--easy-surface-plate", "--easy-surface-menu-plate"].every((name) => chunk.includes(name)));
	const bad = chunk.replace('api.value("plateOpacity")', 'api.value("paperOpacity")');
	const badReport = validatePack(bad, sample, segments);
	check("validator rejects a pack that reads paperOpacity instead of plateOpacity",
		badReport.failures.some((line) => line.includes("plateOpacity")),
		badReport.failures.join(" | "));
}

// ── 13. the identity layer ──
//
// `identity` is required, and four properties have to hold or the layer is
// decoration that looks like a feature:
//
//   · a spec without it is refused (it is the one capability that is mandatory)
//   · a reference to an element nobody defined is refused, because the alternative
//     is `{{identity.glyphs.alt}}` rendering literally in the tab title
//   · a declared glyph nobody references is refused, because that is config that
//     paints nothing
//   · expansion leaves no `{{` behind
//
// Plus the motif list must be closed: a typo that fell through to "no decoration"
// would look like a deliberate minimal choice.
{
	const { normalize } = await import("../lib/spec.js");
	const { MOTIFS } = await import("../lib/identity.js");

	const base = {
		id: "identprobe", name: "个性探针", en: "IDENT", tagline: "t", prefix: "ip",
		identity: { glyphs: { main: "◈" } },
		palette: { ink: "#0d0a16", accent: "#f08cae" }
	};

	let refused = false;
	let message = "";
	try {
		// `base` carries an identity (every temp spec needs one), so the refusal
		// case has to strip it — otherwise this checks nothing.
		const { identity, ...withoutIdentity } = base;
		normalize(withoutIdentity);
	} catch (error) {
		refused = true;
		message = error.message;
	}
	check("a spec without identity is refused", refused && /identity.*is required/.test(message),
		message.slice(0, 90));

	// A reference to an undefined element must fail at normalize time, naming the
	// field — a rendered `{{...}}` in the tab title is a user-visible defect.
	//
	// `dockGlyph` is set explicitly so `glyphs.main` is not "declared but unused",
	// which would trip a different error first and hide the one under test.
	let unresolved = false;
	let unresolvedMessage = "";
	try {
		normalize({
			...base,
			identity: { glyphs: { main: "❖" } },
			copy: { tabBase: "{{identity.glyphs.alt}} DSH", dockGlyph: "{{identity.glyphs.main}}" }
		});
	} catch (error) {
		unresolved = true;
		unresolvedMessage = error.message;
	}
	// The message must say "does not define", not merely name the path: a mutated
	// `expand` that skips the undefined check falls through to the type check and
	// still names the path, so a looser assertion would pass with the guard removed.
	check("a reference to an undefined identity element is refused",
		unresolved && unresolvedMessage.includes("does not define glyphs.alt"),
		unresolvedMessage.slice(0, 90));

	// A declared-but-unused glyph is refused, except `main`, which backs dockGlyph.
	let unused = false;
	let unusedMessage = "";
	try {
		normalize({
			...base,
			identity: { glyphs: { main: "❖", alt: "◇" } }
		});
	} catch (error) {
		unused = true;
		unusedMessage = error.message;
	}
	check("a declared glyph nothing references is refused",
		unused && unusedMessage.includes("glyphs.alt"), unusedMessage.slice(0, 90));

	// And the happy path: a referenced glyph expands to the literal.
	const ok = normalize({
		...base,
		identity: { glyphs: { main: "❖", alt: "◇" }, motif: "bracket" },
		copy: { tabBase: "{{identity.glyphs.main}} DSH", emptyLine: "{{identity.glyphs.alt}} x {{identity.glyphs.alt}}" }
	});
	check("references expand to their glyphs",
		ok.copy.tabBase === "❖ DSH" && ok.copy.emptyLine === "◇ x ◇",
		JSON.stringify({ tab: ok.copy.tabBase, empty: ok.copy.emptyLine }));
	check("no reference survives expansion", !/\{\{/.test(JSON.stringify(ok.copy)),
		JSON.stringify(ok.copy).slice(0, 80));

	// The motif list is closed.
	let badMotif = false;
	try {
		normalize({ ...base, identity: { glyphs: { main: "❖" }, motif: "typo" } });
	} catch (error) {
		badMotif = true;
	}
	check("an unknown motif is refused", badMotif && MOTIFS.includes("bracket"));
}

// ── 14. shapes drive the block silhouette ──
//
// `identity.shapes` existed but nothing consumed it — a declared value that changed
// nothing, which is worse than no value because it looks like a feature. It now feeds
// `blockMark: "shape"`, and the pair is enforced both ways: a shape block without a
// shape is refused, and a declared shape with no shape block is refused.
{
	const { normalize } = await import("../lib/spec.js");
	const { blockShape } = await import("../lib/shapes.js");

	const base = {
		id: "shapeprobe", name: "形状探针", en: "SHAPE", tagline: "t", prefix: "sp",
		palette: { ink: "#0d0a16", accent: "#f08cae" }
	};

	// A shape block with no shape declared must be refused.
	let noShape = false;
	let noShapeMessage = "";
	try {
		normalize({
			...base,
			identity: { glyphs: { main: "❖" } },
			design: { blockMark: "shape" }
		});
	} catch (error) {
		noShape = true;
		noShapeMessage = error.message;
	}
	check("a shape block without a declared shape is refused",
		noShape && noShapeMessage.includes("shapes.accent"), noShapeMessage.slice(0, 90));

	// And a declared shape with no shape block is the same dead config.
	let noBlock = false;
	let noBlockMessage = "";
	try {
		normalize({
			...base,
			identity: { glyphs: { main: "❖" }, shapes: { accent: "cut" } },
			design: { blockMark: "plain" }
		});
	} catch (error) {
		noBlock = true;
		noBlockMessage = error.message;
	}
	check("a declared shape with no shape block is refused",
		noBlock && noBlockMessage.includes("blockMark"), noBlockMessage.slice(0, 90));

	// The happy path produces a clip-path, and every shape in the closed list does.
	const cut = blockShape("cut", { cut: 10 });
	check("the cut shape emits a clip-path", typeof cut.clip === "string" && cut.clip.includes("polygon"),
		String(cut.clip));
	for (const shape of ["cut", "hexagon", "round", "chevron"]) {
		const geo = blockShape(shape, { cut: 10 });
		check("shape " + shape + " draws something", geo.clip !== null || geo.radius !== undefined,
			JSON.stringify(geo));
	}

	// An unknown shape must throw rather than silently drawing a rectangle.
	let badShape = false;
	try { blockShape("typo", { cut: 10 }); } catch (error) { badShape = true; }
	check("an unknown shape is refused", badShape);
}

// ── 15. topEdge wings + complete removal of reduced-motion degradation ──
{
	const { generateSegments, renderCss } = await import("../lib/generate.js");
	const { normalize } = await import("../lib/spec.js");
	const { resolveRoles } = await import("../lib/palette.js");
	const wingSpec = normalize({
		id: "wingprobe", name: "Wings", en: "WINGS", tagline: "t", prefix: "wp",
		palette: { ink: "#0d0a16", accent: "#f08cae", accent3: "#8f7fd4" },
		identity: { glyphs: { main: "❖" } },
		design: { topEdge: "wings" }
	});
	const css = renderCss(
		generateSegments(wingSpec, resolveRoles(wingSpec.palette, wingSpec.roles)),
		(key, selector) => 'body[data-easy-pack="wingprobe"]:not(.easy-off-' + key + ") " + selector
	);
	check("topEdge wings emits both mirrored root halves",
		css.includes("#root::before") && css.includes("#root::after") && css.includes("width: 32%"));
	check("topEdge wings breathes symmetrically from the outer edges",
		/Wing\s*\{/.test(css) && css.includes("transform-origin: 0% 50%") && css.includes("transform-origin: 100% 50%"));
	check("the generator emits no prefers-reduced-motion degradation block",
		!css.includes("prefers-reduced-motion"));
	check("primaryButton only targets the composer send button",
		css.includes("[data-composer-seat] button[class*='_primary']")
		&& !/g\("primaryButton", "\[class\*='_primary'\]"\)/.test(css));
}
// ── the motif contract: how a card mark may be painted ──
//
// Every check below exists because something broke without it: a rule matched by line
// instead of by brace lost its body and drew nothing; a fixed-size layer without
// width/height stretched to the whole card; a missing helper threw only after the
// contract had already reported success.
{
	const root = join(import.meta.dirname, "..");
	const seen = motifContract({ root, check });
	check("the motif list carries the SVG marks", ["xiangyun", "snowflake", "wings", "chevron"]
		.every((m) => seen.listed.includes(m)), "listed: " + seen.listed.join(", "));
}

console.log("forge " + FORGE_VERSION + " — self-check");
console.log("");
console.log("  " + passes.length + " checks passed");
if (failures.length > 0) {
	console.log("");
	console.log("  " + failures.length + " FAILED:");
	for (const line of failures) console.log("    ✗ " + line);
	process.exit(1);
}
console.log("");
console.log("the framework is internally consistent.");
process.exit(0);
