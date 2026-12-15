// Exercise the host /easy/system route without a running DSH.
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const home = mkdtempSync(join(tmpdir(), "easy-system-"));
process.env.DSH_HOME = home;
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
	const response = await fetch(base + "/easy/system");
	const payload = await response.json();
	need(response.status === 200, "GET status " + response.status);
	need(payload.ok === true, "payload not ok");
	need(payload.pluginVersion === pkg.version,
		"pluginVersion " + payload.pluginVersion + " vs package.json " + pkg.version);
	need(response.headers.get("cache-control") === "no-store", "system route must not cache");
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
