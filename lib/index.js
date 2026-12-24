// dsh-easy-style — host half.
//
// The desktop build of DSH exposes neither Electron's `app.setLoginItemSettings`
// nor `BrowserWindow.maximize()` to renderer plugins, and the web build cannot
// touch the OS at all. So the two OS-level settings live here, on the host side,
// and the renderer talks to them over a tiny HTTP endpoint:
//
//   GET  /easy/system   → current state snapshot
//   PUT  /easy/system   → { autoStart?, autoMaximize?, action?: "maximize" }
//
// Both settings are deliberately in the theme centre rather than in a character
// pack: they describe how the application window behaves, not how a character
// looks, so every future character gets them for free.
//
// Nothing here is destructive: the only files we create are the state file
// (under $DSH_HOME/easy), a log beside it, and — when the user asks for it —
// one .lnk in their own Startup folder, which we delete again when the setting
// is switched off.

import { execFile, spawn } from "node:child_process";
import { chmodSync, createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { readdir as readdirAsync, stat as statAsync } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { registerWallpaperRoutes } from "./wallpaper.js";
import { stylePackSkillProvider } from "./skill.js";

const ROUTE = "/easy/system";
const MAX_BODY_BYTES = 4096;

const STATE_DIR = join(
	process.env.DSH_HOME || join(process.env.USERPROFILE || process.cwd(), ".dsh"),
	"easy"
);
const STATE_FILE = join(STATE_DIR, "system.json");

// `APPDATA` is the normal answer, but an elevated or service-launched host can
// inherit an environment without it. Falling back to the profile keeps the
// switch working there instead of reporting that the startup folder is missing.
const STARTUP_DIR = (() => {
	const roaming = process.env.APPDATA
		|| (process.env.USERPROFILE ? join(process.env.USERPROFILE, "AppData", "Roaming") : "");
	if (!roaming) return "";
	return join(roaming, "Microsoft", "Windows", "Start Menu", "Programs", "Startup");
})();
const SHORTCUT_NAME = "DeepSeek Harness.lnk";

const PACKAGE_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PACKAGE_JSON_FILE = join(PACKAGE_ROOT, "package.json");
const HELPER_FILE = join(PACKAGE_ROOT, "assets", "maximize-window.ps1");
const THINK_ASSET_ROUTE = "/easy/thinking";
const THINK_ASSETS = new Map([
	["/whale-girl.gif", { file: join(PACKAGE_ROOT, "assets", "think-whale-girl.gif"), type: "image/gif" }]
]);
const HELPER_LOG = "maximize.log";
const LOG_LIMIT = 32 * 1024;

const isWin = process.platform === "win32";

const DEFAULT_STATE = { autoStart: false, autoMaximize: false, desktopExe: "", managed: false };

// Published once to the client instead of being duplicated in the bundle: the
// diagnostics report and the settings footer must name the installed version,
// not whichever release last remembered to update a string literal.
function readPluginVersion() {
	try {
		const parsed = JSON.parse(readFileSync(PACKAGE_JSON_FILE, "utf8"));
		return typeof parsed.version === "string" ? parsed.version : "";
	} catch (error) {
		return "";
	}
}

const PLUGIN_VERSION = readPluginVersion();

function readState() {
	try {
		const parsed = JSON.parse(readFileSync(STATE_FILE, "utf8"));
		if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
			return { ...DEFAULT_STATE };
		}
		return {
			autoStart: parsed.autoStart === true,
			autoMaximize: parsed.autoMaximize === true,
			desktopExe: typeof parsed.desktopExe === "string" ? parsed.desktopExe : "",
			managed: parsed.managed === true
		};
	} catch (error) {
		return { ...DEFAULT_STATE };
	}
}

function writeState(state) {
	try {
		mkdirSync(STATE_DIR, { recursive: true });
		writeFileSync(STATE_FILE, JSON.stringify(state, null, "\t") + "\n", "utf8");
		return true;
	} catch (error) {
		return false;
	}
}

const DESKTOP_EXE_RE = /deepseek harness\.exe$/i;

// Name AND presence. The old check matched the file name alone, so a candidate
// built from `dirname(process.execPath)` — which is `...\nodejs\` whenever the
// host runs under a bundled node — "resolved" to a path that does not exist and
// the created shortcut pointed at nothing. Measured: the reported exe was
// `C:\Users\...\Programs\nodejs\DeepSeek Harness.exe`, exeKnown true, no file.
function isDesktopExe(path) {
	if (typeof path !== "string" || path === "") return false;
	if (!DESKTOP_EXE_RE.test(path)) return false;
	try {
		return statSync(path).isFile();
	} catch (error) {
		return false;
	}
}

function climbForExe(start, depth = 8) {
	let dir = start;
	for (let i = 0; i < depth && dir; i++) {
		const candidate = join(dir, "DeepSeek Harness.exe");
		if (existsSync(candidate)) return candidate;
		const parent = dirname(dir);
		if (parent === dir) break;
		dir = parent;
	}
	return "";
}

function desktopExe(state) {
	const candidates = [];
	if (state && state.desktopExe) candidates.push(state.desktopExe);
	if (process.execPath) {
		candidates.push(process.execPath);
		candidates.push(join(dirname(process.execPath), "DeepSeek Harness.exe"));
		const up = climbForExe(dirname(process.execPath));
		if (up) candidates.push(up);
	}
	for (const name of ["DSH_INSTALL_DIR", "DSH_PROFILE_DIR"]) {
		const fromEnv = process.env[name];
		if (!fromEnv) continue;
		const found = climbForExe(fromEnv);
		if (found) candidates.push(found);
	}
	const found = climbForExe(process.cwd());
	if (found) candidates.push(found);

	for (const candidate of candidates) if (isDesktopExe(candidate)) return candidate;
	return process.execPath || "";
}

function shortcutPath() {
	if (!STARTUP_DIR) return "";
	return join(STARTUP_DIR, SHORTCUT_NAME);
}

// ── the startup folder, as a set rather than one fixed file name ──
//
// The switch used to look for, and delete, exactly `DeepSeek Harness.lnk`. A
// renamed copy, a `(2)` duplicate, or a leftover `DSH.lnk` therefore survived,
// and — worse — `shortcutExists()` answered "off" while the startup folder still
// held a DSH shortcut. Name hint plus target check is what makes the switch
// describe the folder instead of one file inside it.
const SHORTCUT_HINT = /deepseek harness|(^|[^a-z])dsh([^a-z]|$)/i;

function looksLikeDshName(name) {
	return typeof name === "string" && /\.lnk$/i.test(name) && SHORTCUT_HINT.test(name);
}

// Async directory read plus a cheap fingerprint. Directory times catch
// add/remove/rename; each candidate's size/mtime catches an in-place target
// edit. Names alone are never proof of ownership.
async function readShortcutListing() {
	if (!STARTUP_DIR) return { names: [], key: "" };
	try {
		const dir = await statAsync(STARTUP_DIR);
		if (!dir.isDirectory()) return { names: [], key: "" };
		const names = (await readdirAsync(STARTUP_DIR)).filter(looksLikeDshName).sort((a, b) => a.localeCompare(b));
		const marks = [];
		for (const name of names) {
			try {
				const file = await statAsync(join(STARTUP_DIR, name));
				marks.push([name, file.mtimeMs, file.ctimeMs, file.size]);
			} catch (error) {
				marks.push([name, "missing"]);
			}
		}
		return { names, key: JSON.stringify([dir.mtimeMs, dir.ctimeMs, dir.size, marks]) };
	} catch (error) {
		return { names: [], key: "" };
	}
}

async function dshShortcutNames() {
	return (await readShortcutListing()).names;
}

// Authoritative: every .lnk with its target. One asynchronous PowerShell spawn,
// never a synchronous one. Returns null when COM is unavailable so callers can
// apply their existing name-only fallback and report it honestly.
async function readShortcutIndex() {
	if (!STARTUP_DIR) return null;
	const script = [
		"$ws = New-Object -ComObject WScript.Shell",
		"$items = @()",
		"Get-ChildItem -LiteralPath " + psQuote(STARTUP_DIR) + " -Filter '*.lnk' -File -ErrorAction SilentlyContinue | ForEach-Object { $t = ''; try { $t = $ws.CreateShortcut($_.FullName).TargetPath } catch { }; $items += [pscustomobject]@{ name = $_.Name; path = $_.FullName; target = $t } }",
		"@{ items = @($items) } | ConvertTo-Json -Compress -Depth 4"
	].join("; ");
	const result = await runPowerShellCapture(script, 15000);
	if (!result.ok) return null;
	try {
		const parsed = JSON.parse(result.stdout.trim() || "{}");
		const items = parsed !== null && Array.isArray(parsed.items) ? parsed.items : [];
		return items
			.filter((item) => item !== null && typeof item === "object"
				&& typeof item.name === "string" && typeof item.path === "string")
			.map((item) => ({
				name: item.name,
				path: item.path,
				target: typeof item.target === "string" ? item.target : ""
			}));
	} catch (error) {
		return null;
	}
}

// The rule the user approved: the file name says DSH, and the target really is
// the desktop executable. Our own file name is exempt from the target check —
// a corrupt .lnk under the exact name is still ours and still starts nothing.
function shouldRemove(entry) {
	if (entry === null || typeof entry !== "object") return false;
	const name = typeof entry.name === "string" ? entry.name : "";
	if (!looksLikeDshName(name)) return false;
	if (name.toLowerCase() === SHORTCUT_NAME.toLowerCase()) return true;
	return DESKTOP_EXE_RE.test(String(entry.target || ""));
}

// Delete and verify. `rmSync` with `force` swallows ENOENT and reports nothing
// else, so the answer has to be the file's absence, not the absence of a throw.
function deleteShortcutFile(path) {
	for (let attempt = 0; attempt < 2; attempt++) {
		try {
			rmSync(path, { force: true });
		} catch (error) {
			// A read-only .lnk throws EPERM; clear the bit below and try once more.
		}
		if (!existsSync(path)) return true;
		try {
			chmodSync(path, 0o666);
		} catch (error) {
			// Nothing else to try: the caller reports the file as remaining.
		}
	}
	return !existsSync(path);
}

async function removeShortcuts() {
	if (!STARTUP_DIR) {
		return { removed: [], remaining: [], error: "找不到启动文件夹（APPDATA 与 USERPROFILE 都为空）。" };
	}
	const names = await dshShortcutNames();
	if (names.length === 0) return { removed: [], remaining: [], error: "" };

	forgetShortcutIndex();
	const index = await readShortcutIndex();
	const entries = index === null
		? names.map((name) => ({ name, path: join(STARTUP_DIR, name), target: "" }))
		: index.filter(shouldRemove);

	const removed = [];
	const remaining = [];
	for (const entry of entries) {
		if (deleteShortcutFile(entry.path)) {
			if (!removed.includes(entry.name)) removed.push(entry.name);
		} else if (!remaining.includes(entry.name)) {
			remaining.push(entry.name);
		}
	}
	// Re-read instead of trusting the loop: a file we never saw in the index
	// still counts as remaining, and the switch must not claim otherwise. The
	// re-scan is ownership-aware on purpose — a decoy named `DSH …` that points
	// elsewhere was never a candidate, and reporting it as "could not delete"
	// would blame the wrong thing. Measured with one decoy present: the old
	// message named a file we had deliberately left alone.
	for (const name of await dshShortcutNames()) {
		if (!entries.some((entry) => entry.name === name)) continue;
		if (!removed.includes(name) && !remaining.includes(name)) remaining.push(name);
	}
	forgetShortcutIndex();
	return { removed, remaining, error: "" };
}

// The switch answers "is there a DSH shortcut in the folder", and a name alone
// is not an answer: a `DSH decoy.lnk` pointing at another program starts
// nothing. So the target decides here exactly as it decides for deletion — but
// the answer is memoised, because GET runs on every settings paint and a
// PowerShell spawn per paint is not free. One spawn covers a burst, and every
// delete clears it.
const SHORTCUT_FAIL_RETRY_MS = 5000;
let shortcutIndexGeneration = 0;
let shortcutIndexCache = { at: 0, value: null, key: "", generation: 0 };
let shortcutIndexFlight = null;

function rememberShortcutIndex(listing, value, generation) {
	if (shortcutIndexGeneration !== generation || listing.key === "") return;
	shortcutIndexCache = { at: Date.now(), value, key: listing.key, generation };
}

async function readShortcutIndexCached(listing) {
	const generation = shortcutIndexGeneration;
	const current = listing === undefined || listing === null ? await readShortcutListing() : listing;
	if (current.names.length === 0) return [];
	const cached = shortcutIndexCache;
	if (cached.generation === generation && cached.key === current.key) {
		if (cached.value !== null || Date.now() - cached.at < SHORTCUT_FAIL_RETRY_MS) return cached.value;
	}
	const flight = shortcutIndexFlight;
	if (flight !== null && flight.generation === generation && flight.key === current.key) return flight.promise;
	const promise = (async () => {
		const value = await readShortcutIndex();
		rememberShortcutIndex(current, value, generation);
		return value;
	})();
	const record = { generation, key: current.key, promise };
	shortcutIndexFlight = record;
	try {
		return await promise;
	} finally {
		if (shortcutIndexFlight === record) shortcutIndexFlight = null;
	}
}

function forgetShortcutIndex() {
	shortcutIndexGeneration += 1;
	shortcutIndexCache = { at: 0, value: null, key: "", generation: shortcutIndexGeneration };
}

// What we own: a DSH-looking name whose target is really the desktop app. An
// unreadable index falls back to names alone — COM missing is not a reason to
// call a shortcut unknown, and the sweep says so in its report.
async function ownedShortcutNames() {
	const listing = await readShortcutListing();
	const names = listing.names;
	if (names.length === 0) return [];
	const index = await readShortcutIndexCached(listing);
	if (index === null) return names;
	return index
		.filter((entry) => shouldRemove(entry) && names.includes(entry.name))
		.map((entry) => entry.name);
}

async function shortcutExists() {
	return (await ownedShortcutNames()).length > 0;
}

// PowerShell single-quoted literal: the only escape needed is doubling a quote,
// which keeps a path with `$` or a backtick from being interpolated.
function psQuote(text) {
	return "'" + String(text).replace(/'/g, "''") + "'";
}

function powerShellExe() {
	if (process.env.SystemRoot) {
		const full = join(
			process.env.SystemRoot,
			"System32",
			"WindowsPowerShell",
			"v1.0",
			"powershell.exe"
		);
		if (existsSync(full)) return full;
	}
	return "powershell.exe";
}

function runPowerShell(script, timeout = 20000) {
	return new Promise((resolve) => {
		try {
			execFile(
				powerShellExe(),
				["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
				{ timeout, windowsHide: true, encoding: "utf8" },
				(error, stdout, stderr) => {
					if (error) {
						const detail = String(stderr || stdout || error.message || "").trim().slice(0, 400);
						const code = typeof error.code === "number" ? error.code : -1;
						resolve({ ok: false, code, error: detail || "PowerShell 退出码 " + String(error.code || 1) });
						return;
					}
					resolve({ ok: true, code: 0, error: "" });
				}
			);
		} catch (error) {
			resolve({ ok: false, code: -1, error: String(error).slice(0, 400) });
		}
	});
}

function runPowerShellCapture(script, timeout = 20000) {
	return new Promise((resolve) => {
		try {
			execFile(
				powerShellExe(),
				["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
				{ timeout, windowsHide: true, encoding: "utf8", maxBuffer: 1024 * 1024 },
				(error, stdout, stderr) => {
					if (error) {
						const detail = String(stderr || stdout || error.message || "").trim().slice(0, 400);
						const code = typeof error.code === "number" ? error.code : -1;
						resolve({
							ok: false,
							code,
							stdout: String(stdout || ""),
							error: detail || "PowerShell 退出码 " + String(error.code || 1)
						});
						return;
					}
					resolve({ ok: true, stdout: String(stdout || ""), error: "" });
				}
			);
		} catch (error) {
			resolve({ ok: false, stdout: "", error: String(error).slice(0, 400) });
		}
	});
}

async function setAutoStart(on, state) {
	if (!isWin) return "开机自启只支持 Windows 桌面版。";
	const path = shortcutPath();
	if (!path) return "找不到启动文件夹（APPDATA 与 USERPROFILE 都为空）。";

	if (!on) {
		const sweep = await removeShortcuts();
		lastCleanup = sweep;
		if (sweep.remaining.length > 0) {
			return "有 " + sweep.remaining.length + " 个启动快捷方式没能删除："
				+ sweep.remaining.join("、") + "（可能被占用或权限不足）。";
		}
		return "";
	}
	lastCleanup = { removed: [], remaining: [] };

	const exe = desktopExe(state);
	if (!isDesktopExe(exe)) {
		return "找不到 DSH 桌面程序（DeepSeek Harness.exe），开机自启只在桌面版可用。";
	}
	try {
		mkdirSync(STARTUP_DIR, { recursive: true });
	} catch (error) {
		return "无法创建启动文件夹：" + String(error).slice(0, 200);
	}

	const script = [
		"$ws = New-Object -ComObject WScript.Shell",
		"$sc = $ws.CreateShortcut(" + psQuote(path) + ")",
		"$sc.TargetPath = " + psQuote(exe),
		"$sc.WorkingDirectory = " + psQuote(dirname(exe)),
		"$sc.WindowStyle = 3",
		"$sc.Description = 'DeepSeek Harness'",
		"$sc.Save()"
	].join("; ");
	forgetShortcutIndex();
	const result = await runPowerShell(script, 10000);
	if (!result.ok) return "创建启动快捷方式失败：" + result.error;

	// Read back freshly after our own write; never verify the new target with a
	// pre-write index. The successful read seeds the fingerprint cache so the
	// snapshot that follows this PUT does not spawn a second PowerShell.
	const generation = shortcutIndexGeneration;
	const listing = await readShortcutListing();
	const index = await readShortcutIndex();
	const created = index === null ? null : index.find((entry) => entry.path.toLowerCase() === path.toLowerCase());
	if (created !== null && created.target !== "" && created.target.toLowerCase() !== exe.toLowerCase()) {
		deleteShortcutFile(path);
		forgetShortcutIndex();
		return "启动快捷方式指向了错误的目标（" + created.target + "），已删除。";
	}
	rememberShortcutIndex(listing, index, generation);
	return "";
}

function helperLogPath() {
	return join(STATE_DIR, HELPER_LOG);
}

function readHelperLog(lines = 3) {
	try {
		const tail = readFileSync(helperLogPath(), "utf8").trim().split(/\r?\n/).filter(Boolean);
		return tail.slice(-lines).join(" · ").slice(0, 400);
	} catch (error) {
		return "";
	}
}

function helperPath() {
	try {
		return statSync(HELPER_FILE).isFile() ? HELPER_FILE : "";
	} catch (error) {
		return "";
	}
}

function targetProcessName(state) {
	const exe = desktopExe(state);
	const base = exe.split(/[\\/]/).pop() || "";
	const name = base.replace(/\.exe$/i, "");
	if (/deepseek harness/i.test(name)) return "DeepSeek Harness";
	return name || "DeepSeek Harness";
}

let lastMaximizeError = "";
let maximizeRun = null;
const AUTO_MAXIMIZE_RETRY_MS = 5000;
// The last sweep's outcome, published so the settings page can say what
// survived instead of only that something went wrong.
let lastCleanup = { removed: [], remaining: [] };

// One helper at a time. A boot timer, a repeated PUT or a manual click that
// lands while a helper is still polling joins the active run instead of
// spawning another PowerShell process. A later explicit click after success
// starts a new run normally.
function applyMaximize() {
	if (!isWin) {
		lastMaximizeError = "只支持 Windows。";
		return null;
	}
	if (maximizeRun !== null) return maximizeRun;
	const script = helperPath();
	if (!script) {
		lastMaximizeError = "找不到 assets/maximize-window.ps1（插件文件不完整）。";
		return null;
	}
	const log = helperLogPath();
	try {
		mkdirSync(STATE_DIR, { recursive: true });
		if (existsSync(log) && statSync(log).size > LOG_LIMIT) rmSync(log, { force: true });
	} catch (error) {
		// A missing log directory is not fatal: the helper recreates the file.
	}

	const state = readState();
	const run = { child: null, done: false, code: null, error: "", finished: null, resolveFinished: null };
	run.finished = new Promise((resolve) => { run.resolveFinished = resolve; });
	try {
		run.child = spawn(
			powerShellExe(),
			[
				"-NoProfile",
				"-NonInteractive",
				"-ExecutionPolicy",
				"Bypass",
				"-WindowStyle",
				"Hidden",
				"-File",
				script,
				"-Log",
				log,
				"-Process",
				targetProcessName(state)
			],
			// NOT detached: with DETACHED_PROCESS (no console) powershell.exe exits
			// immediately without running the script. A normal, hidden, unref'd child
			// does the work and cannot keep DSH alive.
			{ stdio: "ignore", windowsHide: true }
		);
	} catch (error) {
		lastMaximizeError = String(error).slice(0, 400);
		return null;
	}
	maximizeRun = run;
	lastMaximizeError = "";
	let settled = false;
	const finish = (code, failure) => {
		if (settled) return;
		settled = true;
		run.done = true;
		run.code = code;
		if (failure) {
			run.error = failure;
			lastMaximizeError = failure;
		}
		if (maximizeRun === run) maximizeRun = null;
		run.resolveFinished({ code, error: run.error });
	};
	run.child.on("error", (error) => { finish(-1, String(error).slice(0, 400)); });
	run.child.on("exit", (code) => { finish(typeof code === "number" ? code : 1, ""); });
	run.child.unref();
	return run;
}

// Boot gets one delayed attempt. Only a failed/abnormally exited run is
// followed by one deferred retry, and only while autoMaximize is still wanted.
function startAutoMaximize(disposers) {
	let stopped = false;
	let timer = null;
	let retried = false;
	const attempt = async () => {
		if (stopped || !isWin || readState().autoMaximize !== true) return;
		const run = applyMaximize();
		if (run === null) return;
		const outcome = await run.finished;
		if (stopped || !isWin || readState().autoMaximize !== true) return;
		if (outcome.code === 0 || retried) return;
		retried = true;
		arm(AUTO_MAXIMIZE_RETRY_MS);
	};
	const arm = (delay) => {
		if (stopped || timer !== null) return;
		timer = setTimeout(() => {
			timer = null;
			void attempt();
		}, delay);
		if (typeof timer.unref === "function") timer.unref();
	};
	disposers.push(() => {
		stopped = true;
		if (timer !== null) {
			clearTimeout(timer);
			timer = null;
		}
	});
	arm(1200);
}

async function snapshot(state) {
	const exe = desktopExe(state);
	const helper = helperPath();
	const shortcuts = await ownedShortcutNames();
	return {
		ok: true,
		pluginVersion: PLUGIN_VERSION,
		platform: process.platform,
		supported: isWin,
		autoStart: shortcuts.length > 0,
		shortcuts,
		removed: lastCleanup.removed,
		remaining: lastCleanup.remaining,
		autoMaximize: state.autoMaximize,
		exe,
		exeKnown: isDesktopExe(exe),
		startupDir: STARTUP_DIR,
		shortcut: shortcutPath(),
		helper,
		helperOk: helper !== "",
		processName: targetProcessName(state),
		maximizeLog: readHelperLog(),
		maximizeError: lastMaximizeError,
		note: isWin ? "" : "这两个功能只在 Windows 桌面版可用。"
	};
}

function sendJson(res, code, payload) {
	const body = Buffer.from(JSON.stringify(payload), "utf8");
	res.statusCode = code;
	res.setHeader("Content-Type", "application/json; charset=utf-8");
	res.setHeader("Content-Length", String(body.length));
	res.setHeader("Cache-Control", "no-store");
	res.end(body);
}

let systemWriteTail = Promise.resolve();

// Mutations are rare and composite (PowerShell write -> readback -> state file),
// so run them one at a time. GETs never join this queue's work; they only wait
// for an already-running mutation before taking their snapshot, preserving the
// old synchronous endpoint's ordering without blocking the host event loop.
function serializeSystemWrite(task) {
	const run = systemWriteTail.then(task, task);
	systemWriteTail = run.then(() => undefined, () => undefined);
	return run;
}

function reportSystemFailure(res, error) {
	try {
		if (!res.headersSent) {
			sendJson(res, 500, { ok: false, error: String(error && error.message ? error.message : error).slice(0, 160) });
		} else if (!res.writableEnded) {
			res.end();
		}
	} catch (sendError) { /* response already gone */ }
}

function handle(req, res) {
	if (req.method === "GET") {
		void systemWriteTail.then(async () => {
			const payload = await snapshot(readState());
			if (!res.headersSent) sendJson(res, 200, payload);
		}).catch((error) => reportSystemFailure(res, error));
		return;
	}
	if (req.method !== "PUT") {
		sendJson(res, 405, { ok: false, error: "method not allowed" });
		return;
	}

	let size = 0;
	let tooLarge = false;
	const chunks = [];
	req.on("data", (chunk) => {
		size += chunk.length;
		if (size > MAX_BODY_BYTES) {
			tooLarge = true;
			return;
		}
		chunks.push(chunk);
	});
	req.on("error", () => {
		sendJson(res, 400, { ok: false, error: "request stream failed" });
	});
	req.on("end", () => {
		if (tooLarge) {
			sendJson(res, 413, { ok: false, error: "payload too large" });
			return;
		}
		let parsed;
		try {
			parsed = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
		} catch (error) {
			sendJson(res, 400, { ok: false, error: "invalid JSON body" });
			return;
		}
		if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
			sendJson(res, 400, { ok: false, error: "body must be an object" });
			return;
		}

		void serializeSystemWrite(async () => {
			const state = readState();
			const next = { ...state };
			let failureText = "";

			if (typeof parsed.autoStart === "boolean") {
				next.autoStart = parsed.autoStart;
				const failure = await setAutoStart(parsed.autoStart, next);
				if (failure) failureText = failure;
				// "Managed" means a shortcut of ours is still on disk, which is what
				// lets the startup sweep finish a delete that was blocked last run.
				// It reads the SWEEP's leftover, not the folder: a decoy that is not
				// ours must never keep the boot repair retrying forever.
				next.managed = lastCleanup.remaining.length > 0;
			}
			if (parsed.action === "cleanup" && isWin) {
				lastCleanup = await removeShortcuts();
				next.managed = lastCleanup.remaining.length > 0;
				if (lastCleanup.remaining.length > 0) {
					failureText = failureText || ("有 " + lastCleanup.remaining.length + " 个启动快捷方式没能删除："
						+ lastCleanup.remaining.join("、") + "。");
				}
			}
			if (typeof parsed.autoMaximize === "boolean") {
				next.autoMaximize = parsed.autoMaximize;
				if (parsed.autoMaximize && isWin) applyMaximize();
			}
			if (parsed.action === "maximize" && isWin) applyMaximize();

			if (!writeState(next)) failureText = failureText || "无法写入插件状态文件。";
			const payload = await snapshot(next);
			if (failureText) payload.error = failureText;
			if (!res.headersSent) sendJson(res, 200, payload);
		}).catch((error) => reportSystemFailure(res, error));
	});
}

function handleThinkAsset(req, res) {
	let pathname = "";
	try { pathname = new URL(req.url || "/", "http://x").pathname; } catch (error) { pathname = ""; }
	const entry = THINK_ASSETS.get(pathname.slice(THINK_ASSET_ROUTE.length));
	if (req.method !== "GET" && req.method !== "HEAD") {
		res.statusCode = 405;
		res.setHeader("Allow", "GET, HEAD");
		res.end();
		return;
	}
	if (entry === undefined) {
		res.statusCode = 404;
		res.setHeader("Content-Type", "text/plain; charset=utf-8");
		res.end("not found");
		return;
	}
	let size = 0;
	try { size = statSync(entry.file).size; } catch (error) { size = 0; }
	if (size <= 0) {
		res.statusCode = 404;
		res.setHeader("Content-Type", "text/plain; charset=utf-8");
		res.end("not found");
		return;
	}
	res.statusCode = 200;
	res.setHeader("Content-Type", entry.type);
	res.setHeader("Content-Length", String(size));
	res.setHeader("Cache-Control", "public, max-age=86400");
	res.setHeader("X-Content-Type-Options", "nosniff");
	if (req.method === "HEAD") { res.end(); return; }
	const stream = createReadStream(entry.file);
	stream.on("error", () => { if (!res.headersSent) { res.statusCode = 500; res.end(); } else res.destroy(); });
	stream.pipe(res);
}

export const inject = ["webServer", "skills"];

export function apply(ctx) {
	const disposers = [];
	// easy-style-pack-forge Skill, bundled in this plugin. Registered next to
	// the HTTP routes so one plugin install brings both the theme and the way
	// to make new style packs.
	try {
		const disposeSkill = ctx.skills.registerProvider(() => stylePackSkillProvider);
		if (typeof disposeSkill === "function") disposers.push(disposeSkill);
	} catch (error) {
		console.error("[dsh-easy-style] failed to register the style-pack skill provider", error);
	}
	try {
		// `prefix` (not `exact`) keeps a hot reload from throwing on a duplicate route.
		disposers.push(ctx.webServer.register({ kind: "prefix", path: ROUTE, handler: handle }));
	} catch (error) {
		console.error("[dsh-easy-style] failed to register", ROUTE, error);
	}

	// Wallpaper bytes are their own concern (see lib/wallpaper.js): the list
	// endpoint enumerates a folder, the media endpoint streams one file with
	// Range support, and the thumb endpoint extracts a first frame with ffmpeg.
	// Registered separately so a failure there cannot take the system-
	// integration route down with it.
	try {
		disposers.push(registerWallpaperRoutes(
			(route) => ctx.webServer.register(route),
			{ cacheRoot: STATE_DIR }
		));
	} catch (error) {
		console.error("[dsh-easy-style] failed to register wallpaper routes", error);
	}

	// Bundled default thinking image. Same origin as the page; only the one
	// known asset is addressable, with no filesystem path from the request.
	try {
		disposers.push(ctx.webServer.register({ kind: "prefix", path: THINK_ASSET_ROUTE, handler: handleThinkAsset }));
	} catch (error) {
		console.error("[dsh-easy-style] failed to register thinking asset route", error);
	}

	const state = readState();
	let disposed = false;
	// Finish a delete that failed last run. Only when we know the shortcut was
	// ours: a DSH shortcut the user made by hand must not vanish on boot just
	// because the stored setting happens to read false. The ownership probe is
	// asynchronous and the sweep itself is a serialized, fresh-index operation.
	if (isWin && state.managed === true && state.autoStart === false) {
		void (async () => {
			try {
				if (!(await shortcutExists())) return;
				await serializeSystemWrite(async () => {
					if (disposed) return;
					const current = readState();
					if (!isWin || current.managed !== true || current.autoStart !== false) return;
					lastCleanup = await removeShortcuts();
					if (disposed) return;
					writeState({ ...current, managed: lastCleanup.remaining.length > 0, autoStart: false });
				});
			} catch (error) {
				console.error("[dsh-easy-style] failed to repair startup shortcut", error);
			}
		})();
	}
	if (state.autoMaximize && isWin) startAutoMaximize(disposers);

	return () => {
		disposed = true;
		for (const dispose of disposers) {
			try {
				dispose();
			} catch (error) {
				// Ignore: the host is shutting down.
			}
		}
	};
}
