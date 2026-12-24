// The identity layer: the elements that make a pack recognisable across its own
// surfaces, as opposed to its palette.
//
// Why this exists
// ---------------
// Before this module, a pack's "brand" was a handful of literals scattered through
// its spec: 蕾米埃尔's `❖` lived in `copy.tabBase` AND `copy.dockGlyph`, written
// twice by hand, with nothing checking the two agreed. The other three packs had a
// single glyph in `dockGlyph` and no presence anywhere else, so nothing about them
// carried from one surface to another.
//
// The fix is to name the elements once and reference them everywhere:
//
//     "identity": { "glyphs": { "main": "❖" }, "motif": "bracket" }
//     "copy": { "tabBase": "{{identity.glyphs.main}} DSH · 蕾米埃尔" }
//
// `identity` is REQUIRED. A pack without identity elements is a pack with no
// recognition beyond its colours, which is the thing this framework exists to
// avoid — see FRAMEWORK.md §12 for why this is an explicit exception to
// "new capabilities default off".
//
// Reference syntax is `{{identity.<path>}}`, and every reference must resolve:
// a spec that names an element it never defined is refused, and so is one that
// defines an element nothing uses. Both failures are silent without a check —
// the first renders `{{identity.glyphs.alt}}` to the user, the second leaves
// dead config that looks like it does something.

// What a motif may be. Each name corresponds to a drawing in `lib/motifs.js`.
//
// The list is closed on purpose: a typo in a motif name would otherwise fall
// through to "no decoration", which looks like a deliberate minimal choice rather
// than a mistake.
export const MOTIFS = [
	// CSS-only
	"bracket", "chamfer", "rule", "none",
	// SVG data-URI
	"xiangyun", "snowflake", "wings", "chevron", "moon", "crystal", "fang", "tristar", "inkblade", "signal", "lotus", "bone", "gourd", "note", "blade", "fox", "laurel", "starlight", "shield"
];

// Shape names available to slots that draw geometry. Also closed.
export const SHAPES = ["hexagon", "chevron", "cut", "round", "none"];

const REFERENCE = /\{\{identity\.([a-zA-Z][a-zA-Z0-9]*(?:\.[a-zA-Z][a-zA-Z0-9]*)*)\}\}/g;

/**
 * Parse and validate `raw.identity`. Throws on anything malformed.
 *
 * Shape:
 *   {
 *     glyphs: { main: "❖", alt: "◇", bullet: "·" },   // at least `main`
 *     motif: "bracket",
 *     shapes: { accent: "hexagon", corner: "cut" }
 *   }
 */
export function normalizeIdentity(raw, specId) {
	const where = "spec.identity" + (specId === undefined ? "" : " (" + specId + ")");

	if (raw === undefined || raw === null) {
		throw new Error(where + " is required: a pack must declare at least one identity element."
			+ " Minimum: { \"glyphs\": { \"main\": \"❖\" } }. See FRAMEWORK.md §12.");
	}
	if (typeof raw !== "object" || Array.isArray(raw)) {
		throw new Error(where + " must be an object");
	}

	const out = {};

	// ── glyphs ──
	// `main` is mandatory: it is the element that appears in the tab title and the
	// dock, which are the two places a user sees constantly.
	const glyphs = raw.glyphs;
	if (glyphs === undefined || glyphs === null || typeof glyphs !== "object" || Array.isArray(glyphs)) {
		throw new Error(where + ".glyphs must be an object with at least { main: \"...\" }");
	}
	out.glyphs = {};
	for (const [name, value] of Object.entries(glyphs)) {
		if (!/^[a-z][a-zA-Z0-9]*$/.test(name)) {
			throw new Error(where + ".glyphs." + name + " must be lowerCamelCase");
		}
		if (typeof value !== "string" || value.length === 0) {
			throw new Error(where + ".glyphs." + name + " must be a non-empty string");
		}
		// Two glyphs, not one: a 24-character emoji sequence renders as a box on a
		// host without the font, and the failure looks like a broken pack.
		if ([...value].length > 4) {
			throw new Error(where + ".glyphs." + name + " is too long (" + [...value].length
				+ " code points): an identity glyph is a mark, not a word");
		}
		out.glyphs[name] = value;
	}
	if (out.glyphs.main === undefined) {
		throw new Error(where + ".glyphs.main is required — it is what the tab title and the dock show");
	}

	// ── motif ──
	// Optional, but when present it must name a real drawing. The default is
	// `bracket`, which is what every shipped pack's card already uses.
	if (raw.motif === undefined) {
		out.motif = "bracket";
	} else if (typeof raw.motif !== "string" || !MOTIFS.includes(raw.motif)) {
		throw new Error(where + ".motif must be one of: " + MOTIFS.join(", ")
			+ " (got " + JSON.stringify(raw.motif) + ")");
	} else {
		out.motif = raw.motif;
	}

	// ── shapes ──
	if (raw.shapes === undefined) {
		out.shapes = {};
	} else if (typeof raw.shapes !== "object" || raw.shapes === null || Array.isArray(raw.shapes)) {
		throw new Error(where + ".shapes must be an object");
	} else {
		out.shapes = {};
		for (const [name, value] of Object.entries(raw.shapes)) {
			if (!SHAPES.includes(value)) {
				throw new Error(where + ".shapes." + name + " must be one of: " + SHAPES.join(", ")
					+ " (got " + JSON.stringify(value) + ")");
			}
			out.shapes[name] = value;
		}
	}

	return out;
}

/**
 * Every `{{identity.<path>}}` reference in a string, as paths.
 */
export function referencesIn(text) {
	const found = [];
	REFERENCE.lastIndex = 0;
	let m;
	while ((m = REFERENCE.exec(text)) !== null) found.push(m[1]);
	return found;
}

/**
 * Resolve one dotted path against an identity object. Returns undefined when the
 * path does not exist — the caller decides whether that is an error.
 */
export function resolvePath(identity, path) {
	let node = identity;
	for (const part of path.split(".")) {
		if (node === null || node === undefined || typeof node !== "object") return undefined;
		node = node[part];
	}
	return node;
}

/**
 * Expand every reference in a string. Throws on an unresolved path, naming it —
 * a rendered `{{identity.glyphs.alt}}` in the tab title is a user-visible defect,
 * so it must fail here rather than ship.
 */
export function expand(text, identity, label) {
	if (typeof text !== "string") return text;
	return text.replace(REFERENCE, (whole, path) => {
		const value = resolvePath(identity, path);
		if (value === undefined) {
			throw new Error((label === undefined ? "copy" : label) + " references " + whole
				+ " but spec.identity does not define " + path);
		}
		if (typeof value !== "string") {
			throw new Error((label === undefined ? "copy" : label) + " references " + whole
				+ " which resolves to a " + typeof value + ", not a string");
		}
		return value;
	});
}

/**
 * Which identity paths a set of strings actually uses.
 */
export function usedPaths(strings) {
	const used = new Set();
	for (const text of strings) {
		if (typeof text !== "string") continue;
		for (const path of referencesIn(text)) used.add(path);
	}
	return used;
}

/**
 * The paths a spec DEFINES, as dotted strings — `glyphs.main`, `shapes.accent`.
 * `motif` is included as itself, since it is a single value rather than a map.
 */
export function definedPaths(identity) {
	const out = [];
	for (const [name, value] of Object.entries(identity.glyphs)) out.push("glyphs." + name);
	for (const name of Object.keys(identity.shapes)) out.push("shapes." + name);
	if (identity.motif !== undefined) out.push("motif");
	return out;
}
