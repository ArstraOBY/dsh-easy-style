// Exercise the host /easy/system route without a running DSH.
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const home = mkdtempSync(join(tmpdir(), "easy-system-"));
process.env.DSH_HOME = home;
const roaming = join(home, "roaming");
const startup = join(roaming, "Microsoft", "Windows", "Start Menu", "Programs", "Startup");
if (process.platform === "win32") {
	mkdirSync(startup, { recursive: true });
	writeFileSync(join(startup, "DeepSeek Harness.lnk"), "");
	process.env.APPDATA = roaming;
}
const fails = [];
const need = (c, m) => { if (!c) fails.push(m); };
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
let server = null;
try {
	const { apply } = await import("../lib/index.js");
	const routes = [];
	apply({ webServer: { register(route) { routes.push(route); return () => {}; } } });
	const systemRoute = routes.find((route) => route.path === "/easy/system");
	need(systemRoute !== undefined && systemRoute.kind === "prefix", "system route was not registered");
	if (systemRoute === undefined) throw new Error("no system route");
	server = createServer((req, res) => systemRoute.handler(req, res));
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	const base = "http://127.0.0.1:" + server.address().port;
	let beats = 0;
	const heartbeat = setInterval(() => { beats += 1; }, 20);
	const coldStarted = Date.now();
	const response = await fetch(base + "/easy/system");
	const payload = await response.json();
	const coldMs = Date.now() - coldStarted;
	clearInterval(heartbeat);
	need(response.status === 200, "GET status " + response.status);
	need(payload.ok === true, "payload not ok");
	need(payload.pluginVersion === pkg.version,
		"pluginVersion " + payload.pluginVersion + " vs package.json " + pkg.version);
	need(response.headers.get("cache-control") === "no-store", "system route must not cache");
	if (process.platform === "win32") {
		need(payload.autoStart === true && payload.shortcuts.includes("DeepSeek Harness.lnk"),
			"owned startup shortcut was not reported");
		const [a, b] = await Promise.all([
			fetch(base + "/easy/system").then((res) => res.json()),
			fetch(base + "/easy/system").then((res) => res.json())
		]);
		need(a.ok === true && b.ok === true && a.autoStart === true && b.autoStart === true,
			"concurrent snapshots did not agree");
		need(beats >= 2, "host event loop stalled during shortcut inspection (" + beats + " beats)");
		const cachedStarted = Date.now();
		const cached = await fetch(base + "/easy/system").then((res) => res.json());
		const cachedMs = Date.now() - cachedStarted;
		need(cached.autoStart === true && cachedMs < 300,
			"cached snapshot was slow (" + cachedMs + "ms; cold " + coldMs + "ms)");
		const cleaned = await fetch(base + "/easy/system", {
			method: "PUT",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ action: "cleanup" })
		}).then((res) => res.json());
		need(cleaned.ok === true && cleaned.autoStart === false && cleaned.removed.includes("DeepSeek Harness.lnk"),
			"asynchronous cleanup did not remove the owned shortcut");
		console.log("  async shortcut inspection: cold " + coldMs + "ms, cached " + cachedMs
			+ "ms, event-loop beats " + beats + ", cleanup removed 1");
	}
	const post = await fetch(base + "/easy/system", { method: "POST" });
	need(post.status === 405, "POST must be 405, got " + post.status);
} finally {
	if (server !== null) server.close();
	rmSync(home, { recursive: true, force: true });
}
if (fails.length > 0) {
	console.log("SYSTEM HOST FAILED:");
	for (const f of fails) console.log("  - " + f);
	process.exit(1);
}
console.log("SYSTEM HOST OK: pluginVersion matches package.json and the route is no-store.");
process.exit(0);
