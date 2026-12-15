// Mutation test for the 0.24.1 settings-console accessibility pass.
//
// Each mutation undoes exactly one of the new invariants — the tab strip's
// ARIA contract, the visible focus ring, the user-facing copy, or the
// locale-free sorting — and runs the offline suite that is supposed to
// notice. A mutation that survives means the assertion is decorative.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sweep, beginMutation, restore, read, write } from "./mutate-lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const MUTATIONS = [
	{
		name: "the tab button loses its own id",
		file: "lib/client.js",
		from: 'id: "easy-tab-" + item.id,',
		to: 'id: "tab-" + item.id,',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "every tab becomes a tab stop",
		file: "lib/client.js",
		from: 'tabIndex: needle !== "" ? -1 : (activeTab === item.id ? 0 : -1),',
		to: 'tabIndex: 0,',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the panel points at the wrong tab",
		file: "lib/client.js",
		from: '"aria-labelledby": "easy-tab-global"',
		to: '"aria-labelledby": "easy-tab-packs"',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the right arrow stops wrapping",
		file: "lib/client.js",
		from: 'if (key === "ArrowRight") next = TABS[(at + 1) % TABS.length].id;',
		to: 'if (key === "ArrowRight") next = TABS[Math.min(at + 1, TABS.length - 1)].id;',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the keyboard handler stops moving focus",
		file: "lib/client.js",
		from: 'const node = document.getElementById("easy-tab-" + id);',
		to: 'const node = document.getElementById("easy-panel-" + id);',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a searching strip stays clickable",
		file: "lib/client.js",
		from: '".easy-tabs.is-searching .easy-tab { pointer-events: none; }',
		to: '".easy-tabs.is-searching .easy-tab { opacity: 0.5; }',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the strip forgets that it is searching",
		file: "lib/client.js",
		from: 'className: "easy-tabs" + (needle === "" ? "" : " is-searching"),',
		to: 'className: "easy-tabs",',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a tab is never announced as disabled",
		file: "lib/client.js",
		from: '"aria-disabled": needle === "" ? "false" : "true",',
		to: '"aria-disabled": "false",',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the focus ring is drawn in no colour",
		file: "lib/client.js",
		from: '"  outline: 2px solid var(--easy-accent); outline-offset: 2px; }',
		to: '"  outline: none; outline-offset: 2px; }',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the placeholder dot comes back",
		file: "lib/client.js",
		from: '".easy-tablabel { font: inherit; }',
		to: '".easy-tablabel { font: inherit; }", ".easy-tabdot { width: 4px; }',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the footer leaks the storage keys again",
		file: "lib/client.js",
		from: '"设置只保存在本机浏览器里 · 系统优化由桌面端执行 · 页签可用左右方向键切换 · 版本 "',
		to: '"布局写入 localStorage → " + CFG_KEY + " · 版本 "',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "a failed card pastes the raw error back in",
		file: "lib/client.js",
		from: '"加载失败，点卡片重试"',
		to: '"加载失败：" + err',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the subtitle goes back to four tabs",
		file: "lib/client.js",
		from: '"五个分页签分开管理风格、壁纸、播放与个性化',
		to: '"四个分页签分开管理风格、壁纸、播放与个性化',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the hub hardcodes a sorting locale again",
		file: "lib/client.js",
		from: 'picked.sort((a, b) => String(a.name).localeCompare(String(b.name)));',
		to: 'picked.sort((a, b) => String(a.name).localeCompare(String(b.name), "zh"));',
		scripts: ["scripts/check.mjs"]
	},
	{
		name: "the wallpaper host hardcodes a sorting locale again",
		file: "lib/wallpaper.js",
		from: 'names.sort((a, b) => a.name.localeCompare(b.name));',
		to: 'names.sort((a, b) => a.name.localeCompare(b.name, "zh"));',
		scripts: ["scripts/check.mjs"]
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
				encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: ROOT, timeout: 180000
			});
		} catch (error) {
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