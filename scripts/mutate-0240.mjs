// Mutation test for the 0.24.0 release hardening.
//
// Each mutation breaks one new invariant and runs the smallest suite that
// proves it: static/behavioral assertions for fonts, host version and path
// guards, plus the real HTTP probes for response headers.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const MUTATIONS = [
	{
		name: "cyberpunk MiSans fonts default back to on",
		file: "lib/client.cyberpunk.js",
		from: '{ key: "fonts", group: "base", label: "MiSans 字体", en: "MISANS FONTS", def: false,',
		to: '{ key: "fonts", group: "base", label: "MiSans 字体", en: "MISANS FONTS", def: true,',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "cyberpunk fonts are injected even when the switch is off",
		file: "lib/client.cyberpunk.js",
		from: '\t\t\t\tif (!api.get("fonts")) {',
		to: '\t\t\t\tif (false) {',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "host snapshot drops the package version",
		file: "lib/index.js",
		from: '\t\tpluginVersion: PLUGIN_VERSION,',
		to: '\t\tpluginVersion: "",',
		scripts: ["scripts/probe-system-host.mjs"]
	},
	{
		name: "absolute web paths are no longer refused",
		file: "lib/wallpaper.js",
		from: '\tif (isAbsolute(requested)) {',
		to: '\tif (false) {',
		scripts: ["scripts/probe-wallpaper-host.mjs"]
	},
	{
		name: "the lexical containment check is dropped",
		file: "lib/wallpaper.js",
		from: '\tif (!within(base, lexical)) {',
		to: '\tif (false) {',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the web route stops resolving the real target path",
		file: "lib/wallpaper.js",
		from: '\t\tfull = realpathSync(lexical);',
		to: '\t\tfull = lexical;',
		scripts: ["scripts/probe-wallpaper-host.mjs"]
	},
	{
		name: "media responses lose nosniff",
		file: "lib/wallpaper.js",
		from: '\tres.setHeader("Accept-Ranges", "bytes");\n\tres.setHeader("Content-Type", entry.mime);\n\tres.setHeader("X-Content-Type-Options", "nosniff");',
		to: '\tres.setHeader("Accept-Ranges", "bytes");\n\tres.setHeader("Content-Type", entry.mime);',
		scripts: ["scripts/probe-wallpaper-host.mjs"]
	},
	{
		name: "thumbnail responses lose their cross-origin policy",
		file: "lib/wallpaper.js",
		from: '\t\t\t\tres.setHeader("Content-Type", "image/jpeg");\n\t\t\t\tres.setHeader("Content-Length", String(bytes.length));\n\t\t\t\tres.setHeader("Cache-Control", "private, max-age=86400");\n\t\t\t\tres.setHeader("X-Content-Type-Options", "nosniff");\n\t\t\t\tres.setHeader("Cross-Origin-Resource-Policy", "same-origin");',
		to: '\t\t\t\tres.setHeader("Content-Type", "image/jpeg");\n\t\t\t\tres.setHeader("Content-Length", String(bytes.length));\n\t\t\t\tres.setHeader("Cache-Control", "private, max-age=86400");\n\t\t\t\tres.setHeader("X-Content-Type-Options", "nosniff");',
		scripts: ["scripts/probe-wallpaper-host.mjs"]
	}
];

const repaired = sweep();
if (repaired.length > 0) console.log("repaired leftovers: " + repaired.join(", "));
const files = Array.from(new Set(MUTATIONS.map((m) => m.file)));
for (const file of files) {
	if (!beginMutation(file)) {
		console.error("a .mutbak already exists for " + file + "; refusing to start");
		process.exit(2);
	}
}

function run(scripts) {
	for (const script of scripts) {
		try {
			execFileSync(process.execPath, [join(ROOT, script)], {
				encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 120000
			});
		} catch (error) {
			if (error.signal === "SIGTERM" || error.code === "ETIMEDOUT" || error.killed === true) return true;
			return true;
		}
	}
	return false;
}

const dead = [];
try {
	for (const m of MUTATIONS) {
		const src = read(m.file);
		if (!src.includes(m.from)) {
			dead.push(m.name + "  [ANCHOR MISSING]");
			console.log("DEAD    " + m.name + "  [ANCHOR MISSING]");
			continue;
		}
		write(m.file, src.replace(m.from, m.to));
		let caught = false;
		try { caught = run(m.scripts); } finally { write(m.file, src); }
		console.log((caught ? "CAUGHT  " : "DEAD    ") + m.name);
		if (!caught) dead.push(m.name);
	}
} finally {
	for (const file of files) restore(file);
}

console.log("");
if (dead.length === 0) {
	console.log("all " + MUTATIONS.length + " mutations caught");
	process.exit(0);
}
console.log(dead.length + " of " + MUTATIONS.length + " NOT caught:");
for (const d of dead) console.log("  - " + d);
process.exit(1);
